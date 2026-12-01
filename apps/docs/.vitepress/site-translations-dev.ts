import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createMarkdownRenderer, resolvePages, type createServer, type SiteConfig, type UserConfig } from 'vitepress'
import { getApiPageAnchors, LEGACY_API_ANCHOR_IDS, parseApiPageMarkdown } from './api-page'
import { ApiPageError } from './api-page-parser'
import { resolvePageTranslations } from './site-translations'

type VitePlugin = Extract<NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number], { name: string }>
type DevServer = Awaited<ReturnType<typeof createServer>>
type SiteRoutes = Pick<SiteConfig, 'pages' | 'rewrites'>

interface PageAnchors {
    ids: Set<string>
    inputs: Set<string>
}

export function viteFileId(file: string, separator = path.sep): string {
    return file.split(separator).join('/')
}

async function readPageAnchors(site: SiteConfig, source: string, page: string): Promise<PageAnchors> {
    const realPath = path.resolve(site.srcDir, source)
    const ids = new Set<string>()
    const inputs = new Set([viteFileId(realPath)])
    const markdown = await readFile(realPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined
        throw error
    })
    // 片段引入由 VitePress 在 Markdown 渲染前展开，原文不足以确认该页面的锚点。
    if (markdown === undefined || /<!--\s*@include:/u.test(markdown)) return { ids, inputs }

    const md = await createMarkdownRenderer(site.srcDir, site.markdown, site.site.base, site.logger)
    const { html, calls } = parseApiPageMarkdown(markdown, {
        path: path.resolve(site.srcDir, page),
        realPath,
        relativePath: page,
        cleanUrls: site.cleanUrls ?? false,
        localeIndex: page.startsWith('en/') ? 'en' : 'root',
    }, md)
    const markup = html.replace(/<!--[\s\S]*?-->/gu, '')
    const anchors = markup.matchAll(/<(?:h[1-6]|span|a)(?=\s)(?:"[^"]*"|'[^']*'|[^"'<>])*?\sid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'`=<>]+))/giu)
    for (const [, doubleQuoted, singleQuoted, unquoted] of anchors) {
        ids.add(md.utils.unescapeAll(doubleQuoted ?? singleQuoted ?? unquoted))
    }
    if (calls.length) for (const id of LEGACY_API_ANCHOR_IDS) ids.add(id)
    for (const call of calls) {
        inputs.add(viteFileId(call.generatedFile))
        try {
            for (const id of getApiPageAnchors(call)) ids.add(id)
        } catch (error) {
            if (!(error instanceof ApiPageError) || error.diagnostic.ruleId !== 'API_DATA_UNAVAILABLE') throw error
        }
    }
    return { ids, inputs }
}

export function createSiteTranslations() {
    let server: DevServer
    let site: SiteConfig
    let routes: SiteRoutes
    let refresh = Promise.resolve()
    const buildAnchors = new Map<string, Promise<PageAnchors>>()
    const dependencies = new Map<string, Set<string>>()

    function anchorsFor(siteConfig: SiteConfig, source: string, page: string): Promise<PageAnchors> {
        if (server) return readPageAnchors(siteConfig, source, page)
        const anchors = buildAnchors.get(source) ?? readPageAnchors(siteConfig, source, page)
        buildAnchors.set(source, anchors)
        return anchors
    }

    function refreshDependentPages(file: string) {
        let changed = false
        for (const [source, inputs] of dependencies) {
            if (!inputs.has(file)) continue
            for (const module of server.moduleGraph.getModulesByFile(source) ?? []) {
                server.moduleGraph.invalidateModule(module)
                changed = true
            }
        }
        if (changed) server.hot.send({ type: 'full-reload' })
    }

    const plugin: VitePlugin = {
        name: 'brutx:refresh-site-translations',
        apply: 'serve',
        configureServer(devServer) {
            server = devServer
            site = (server.config as typeof server.config & { vitepress: SiteConfig }).vitepress
            routes = { pages: site.pages, rewrites: site.rewrites }
        },
        watchChange(file, { event }) {
            const watchedFile = viteFileId(file)
            const relative = path.relative(site.srcDir, file)
            if (event === 'update' || !relative.endsWith('.md') || path.isAbsolute(relative) || relative.startsWith(`..${path.sep}`)) {
                refreshDependentPages(watchedFile)
                return
            }

            refresh = refresh.then(async () => {
                // VitePress 独立更新路由缓存，页面数据要等此次文件扫描完成再失效。
                const latest = await resolvePages(site.srcDir, site.userConfig, site.logger)
                const changed = latest.pages.length !== routes.pages.length || latest.pages.some((page, index) =>
                    page !== routes.pages[index] || latest.rewrites.map[page] !== routes.rewrites.map[page],
                )
                routes = latest
                if (event === 'delete') dependencies.delete(watchedFile)
                if (changed) {
                    server.moduleGraph.invalidateAll()
                    server.hot.send({ type: 'full-reload' })
                }
            }).catch((error: unknown) => {
                site.logger.error(`刷新文档译本失败：${String(error)}`)
            })
            return refresh
        },
    }

    const transformPageData: NonNullable<UserConfig['transformPageData']> = async (pageData, { siteConfig }) => {
        const { pages, rewrites } = routes ?? siteConfig
        const { menu, head, translationSource } = resolvePageTranslations({ pages, rewrites, cleanUrls: siteConfig.cleanUrls }, pageData.relativePath)
        const source = viteFileId(path.resolve(siteConfig.srcDir, pageData.filePath))
        if (menu && translationSource) {
            const [current, translated] = await Promise.all([
                anchorsFor(siteConfig, pageData.filePath, pageData.relativePath),
                anchorsFor(siteConfig, translationSource, rewrites.map[translationSource] ?? translationSource),
            ])
            const shared = [...current.ids].filter(id => translated.ids.has(id))
            if (shared.length) menu.anchors = shared
            if (server) dependencies.set(source, new Set([...current.inputs, ...translated.inputs].filter(file => file !== source)))
        } else if (server) {
            dependencies.delete(source)
        }
        return {
            frontmatter: {
                ...pageData.frontmatter,
                languageMenuTarget: menu,
                head: [...(pageData.frontmatter.head ?? []), ...head],
            },
        }
    }

    // 开发态 Markdown 的结果还依赖其他页面是否存在，路由变化后由 Vite 重新转换。
    return { plugin, transformPageData, markdown: { cache: false } }
}
