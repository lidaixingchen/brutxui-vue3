import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { resolvePages, type createServer, type DefaultTheme, type SiteConfig, type UserConfig } from 'vitepress'
import { createApiPageSearchOptions, type ApiPagePluginOptions, type ApiPageSearchOptions } from './api-page'
import { docsPagePath } from './site-translations'

type VitePlugin = Extract<NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number], { name: string }>
type DevServer = Awaited<ReturnType<typeof createServer>>
type SiteRoutes = Pick<SiteConfig, 'pages' | 'rewrites'>

interface SearchDocument {
    id: string
    text: string
    title: string
    titles: string[]
}

interface SearchIndex {
    discardAll(ids: string[]): void
    addAll(documents: SearchDocument[]): void
}

interface PageSearch {
    locale: string
    ids: string[]
    inputs: Set<string>
}

const SEARCH_MODULE = '/@localSearchIndex'
const SEARCH_FIELDS = ['title', 'titles', 'text']
const SEARCH_STORE_FIELDS = ['title', 'titles']

function splitSearchPage(id: string, html: string): SearchDocument[] {
    const groups = html.split(/<h(\d).*?>(.*?<a.*? href="#.*?".*?>.*?<\/a>)<\/h\1>/giu)
    groups.shift()
    const documents: SearchDocument[] = []
    const parents: string[] = []
    const stripTags = (value: string) => value.replace(/<[^>]*>/gu, '')
    for (let i = 0; i < groups.length; i += 3) {
        const [level, heading, content] = groups.slice(i, i + 3)
        const match = /(.*?)<a.*? href="#(.*?)".*?>.*?<\/a>/iu.exec(heading)
        if (!match || !content) continue
        const title = stripTags(match[1]).trim()
        if (!title) continue
        const depth = Number(level) - 1
        const titles = parents.slice(0, depth).filter(Boolean)
        documents.push({ id: match[2] ? `${id}#${match[2]}` : id, title, titles, text: stripTags(content) })
        if (depth === 0) parents.length = 0
        parents[depth] = title
    }
    return documents
}

function collectIncludes(root: string, page: string): Set<string> {
    const inputs = new Set<string>([page])
    function visit(file: string) {
        let source: string
        try {
            source = readFileSync(file, 'utf8')
        } catch {
            // VitePress 保留不可读取的 include 指令，文件出现后仍需刷新引用页。
            return
        }
        for (const [, target] of source.matchAll(/<!--\s*@include:\s*(.+?)\s*-->/gu)) {
            // 区域和行范围由 VitePress 渲染器处理，监听同一个源文件即可。
            const input = target.replace(/#[\w-]+|\{\d*,\d*\}$/gu, '')
            const included = input.startsWith('@')
                ? path.join(root, input.slice(1).replace(/^\//u, ''))
                : path.join(path.dirname(file), input)
            if (inputs.has(included)) continue
            inputs.add(included)
            visit(included)
        }
    }
    visit(page)
    inputs.delete(page)
    return inputs
}

export function createApiSearchDev(pageOptions: ApiPagePluginOptions) {
    const apiInputs = new Map<string, string[]>()
    const pages = new Map<string, PageSearch>()
    const indexes = new Map<string, SearchIndex>()
    let active = false
    let server: DevServer
    let site: SiteConfig
    let routes: SiteRoutes
    let refreshQueue = Promise.resolve()
    let renderPage: (context: { file: string }) => Promise<void>
    const miniSearch: NonNullable<DefaultTheme.LocalSearchOptions['miniSearch']> = {}
    const catalogPath = path.normalize(pageOptions.catalogPath)

    const options: ApiPageSearchOptions & Pick<DefaultTheme.LocalSearchOptions, 'miniSearch'> = {
        ...createApiPageSearchOptions(pageOptions, {
            onRender(file, inputs) {
                if (active) apiInputs.set(path.normalize(file), inputs)
            },
            isDataAvailable(file) {
                return !active || existsSync(file)
            },
        }),
        miniSearch,
    }

    function clearPage(page: string): string | undefined {
        const previous = pages.get(page)
        if (!previous) return
        indexes.get(previous.locale)?.discardAll(previous.ids)
        pages.delete(page)
        return previous.locale
    }

    function invalidateLocales(locales: Set<string>) {
        if (!locales.size) return
        const timestamp = Date.now()
        for (const locale of locales) {
            const module = server.moduleGraph.getModuleById(`${SEARCH_MODULE}${locale}`)
            if (module) server.moduleGraph.invalidateModule(module, undefined, timestamp, true)
        }
        const entry = server.moduleGraph.getModuleById(SEARCH_MODULE)
        if (!entry) return
        server.moduleGraph.invalidateModule(entry, undefined, timestamp, true)
        server.ws.send({
            type: 'update',
            updates: [{ type: 'js-update', path: entry.url, acceptedPath: entry.url, timestamp }],
        })
    }

    async function refresh(file: string, routesChanged: boolean) {
        const relative = path.relative(site.srcDir, file).split(path.sep).join('/')
        const affected = new Set<string>()
        const locales = new Set<string>()
        if (routesChanged) {
            const previous = routes
            routes = await resolvePages(site.srcDir, site.userConfig, site.logger)
            const current = new Set(routes.pages)
            for (const page of previous.pages) {
                if (current.has(page)) continue
                const locale = clearPage(page)
                if (locale) locales.add(locale)
            }
            const known = new Set(previous.pages)
            for (const page of routes.pages) {
                if (!known.has(page) || previous.rewrites.map[page] !== routes.rewrites.map[page]) affected.add(page)
            }
        }
        if (routes.pages.includes(relative)) affected.add(relative)
        if (file === catalogPath) {
            for (const page of routes.pages) affected.add(page)
        }
        for (const [page, data] of pages) {
            if (data.inputs.has(file)) affected.add(page)
        }
        for (const page of affected) {
            try {
                await renderPage({ file: page })
                const locale = pages.get(page)?.locale
                if (locale) locales.add(locale)
            } catch (error) {
                site.logger.error(`刷新文档搜索页面 ${page} 失败：${String(error)}`)
            }
        }
        invalidateLocales(locales)
    }

    const plugin: VitePlugin = {
        name: 'brutx:refresh-api-search',
        apply: 'serve',
        configResolved(config) {
            const native = config.plugins.find(plugin => plugin.name === 'vitepress:local-search')
            if (typeof native?.handleHotUpdate !== 'function') {
                throw new Error('VitePress 本地搜索缺少页面刷新入口')
            }
            // VitePress 1.6 的索引器以源目录为基准读取页面，刷新入口需要相对路径。
            renderPage = native.handleHotUpdate as typeof renderPage
            // 启动和文件事件均由页级索引调度，统一在替换完成后使语言索引失效。
            native.handleHotUpdate = undefined
            native.configureServer = undefined
        },
        async configureServer(devServer) {
            active = true
            server = devServer
            const config = server.config as typeof server.config & { vitepress: SiteConfig }
            site = config.vitepress
            routes = { pages: site.pages, rewrites: site.rewrites }
            server.watcher.add(pageOptions.generatedDir)
            const require = createRequire(import.meta.url)
            const MiniSearch = createRequire(require.resolve('vitepress/package.json'))('minisearch') as {
                new(options: { fields: string[]; storeFields: string[] }): SearchIndex
            }

            // 复用 VitePress 的文件读取、include 展开和 Markdown 渲染，由开发索引处理页级替换。
            miniSearch._splitIntoSections = (file, html) => {
                const absolute = path.normalize(file)
                const page = path.relative(site.srcDir, absolute).split(path.sep).join('/')
                const locale = Object.keys(site.site.locales).find(key => key !== 'root' && page.startsWith(`${key}/`)) ?? 'root'
                const id = path.posix.join(site.site.base, docsPagePath(routes.rewrites.map[page] ?? page, site.cleanUrls))
                const documents = splitSearchPage(id, html)
                const inputs = collectIncludes(site.srcDir, absolute)
                server.watcher.add([...inputs])
                for (const input of apiInputs.get(absolute) ?? []) inputs.add(path.normalize(input))
                apiInputs.delete(absolute)
                clearPage(page)
                const index = indexes.get(locale) ?? new MiniSearch({ fields: SEARCH_FIELDS, storeFields: SEARCH_STORE_FIELDS })
                indexes.set(locale, index)
                index.addAll(documents)
                pages.set(page, { locale, ids: documents.map(document => document.id), inputs })
                return []
            }
            for (const page of routes.pages) await renderPage({ file: page })
        },
        watchChange(file, { event }) {
            const absolute = path.normalize(file)
            const relative = path.relative(site.srcDir, absolute)
            const isMarkdown = relative.endsWith('.md') && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
            if (!isMarkdown && absolute !== catalogPath && ![...pages.values()].some(page => page.inputs.has(absolute))) return
            refreshQueue = refreshQueue
                .then(() => refresh(absolute, isMarkdown && event !== 'update'))
                .catch((error: unknown) => {
                    site.logger.error(`刷新文档搜索失败：${String(error)}`)
                })
            return refreshQueue
        },
        load(id) {
            if (id === SEARCH_MODULE) {
                const loaders = [...indexes.keys()].map(locale => `${JSON.stringify(locale)}: () => import('@localSearchIndex${locale}')`)
                return `export default {${loaders.join(',')}}`
            }
            if (id.startsWith(SEARCH_MODULE)) {
                return `export default ${JSON.stringify(JSON.stringify(indexes.get(id.slice(SEARCH_MODULE.length)) ?? {}))}`
            }
        },
    }
    return { options, plugin }
}
