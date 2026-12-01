import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer, disposeMdItInstance } from 'vitepress'
import type { HeadConfig } from 'vitepress'
import type { ApiGroup } from './api-types'
import type { LanguageMenuTarget } from './site-translations'
import { viteFileId } from './site-translations-dev'

const zhArticle = 'guide/article.md'
const enArticle = `en/${zhArticle}`
const archive = 'changelog/index.md'
const enChangelogGuide = 'en/guide/changelog.md'
const pollIntervalMs = 25
const watchTimeoutMs = 5000
const watcherWriteIntervalMs = 100

test('Windows 文件依赖和 Vite 文件事件使用同一模块路径', () => {
    const root = 'C:/docs'
    const source = path.win32.resolve(root, enArticle)
    const moduleId = `${root}/${enArticle}`
    assert.equal(viteFileId(source, path.win32.sep), moduleId)
    assert.equal(viteFileId(moduleId, path.win32.sep), moduleId)

    const dataFile = '.vitepress/api-generated/example.en.json'
    const input = viteFileId(path.win32.resolve(root, dataFile), path.win32.sep)
    assert.equal(input, viteFileId(`${root}/${dataFile}`, path.win32.sep))
    assert.equal(viteFileId(`/docs/${enArticle}`, path.posix.sep), `/docs/${enArticle}`)
})

test('开发服务同步刷新 API 页面和对应语言的本地搜索索引', async (t) => {
    const root = await mkdtemp(path.join(await realpath(tmpdir()), 'brutx-vitepress-api-search-'))
    t.after(() => rm(root, { recursive: true, force: true }))
    const generatedDir = '.vitepress/api-generated'
    const group = { id: 'component:example', slug: 'example', members: [{ id: 'component:example/Example', name: 'Example' }] }
    const memberId = 'example-prop-label'
    const base = '/fixture/'
    const entryUrl = '/@localSearchIndex'
    const englishPage = 'en/components/example.md'
    const englishRoute = 'en/reference/example.md'
    const englishData = `${generatedDir}/${group.slug}.en.json`
    const catalogFile = `${generatedDir}/catalog.json`
    const catalog = JSON.stringify({ groups: [group] })
    const includeFile = 'fragments/description.md'
    const baseline = 'englishbaselinexq'
    const chinese = 'zhunchangedxq'
    const additional = 'englishaddedxq'
    const replacement = 'englishreplacedxq'
    const guide = 'englishguidetextxq'
    const beforeInclude = 'includeoriginaltextxq'
    const afterInclude = 'includeupdatedtextxq'
    const changedPageText = 'changedpagetextxq'
    const addedPage = 'en/reference/new.md'
    const addedPageText = 'addedpagetextxq'
    const buildTimeoutMs = 30_000
    const require = createRequire(import.meta.url)
    const vitePressPackage = require.resolve('vitepress/package.json')
    const MiniSearch = createRequire(vitePressPackage)('minisearch') as {
        loadJSON(json: string, options: { fields: string[]; storeFields: string[] }): {
            search(term: string): Array<{ id: string }>
        }
    }

    async function write(relativePath: string, content: string) {
        const filename = path.join(root, relativePath)
        await mkdir(path.dirname(filename), { recursive: true })
        await writeFile(filename, content)
    }

    function apiData(locale: ApiGroup['locale'], description: string): string {
        const source = { file: 'example.vue' }
        const data: ApiGroup = {
            id: group.id, name: group.slug, locale,
            components: [{
                ...group.members[0], source,
                members: [{
                    id: memberId, name: 'label', kind: 'props', description, notes: [], source,
                    type: { text: 'string', literals: [], references: [] },
                }],
            }],
        }
        return JSON.stringify(data)
    }

    await symlink(path.resolve(import.meta.dirname, '../node_modules'), path.join(root, 'node_modules'), 'junction')
    await write('.vitepress/config.ts', `
        import { defineConfig } from 'vitepress'
        import { createApiPagePlugin } from ${JSON.stringify(path.join(import.meta.dirname, 'api-page.ts'))}
        import { createApiSearchDev } from ${JSON.stringify(path.join(import.meta.dirname, 'api-search-dev.ts'))}
        const page = {
            docsRoot: ${JSON.stringify(root)},
            generatedDir: ${JSON.stringify(path.join(root, generatedDir))},
            catalogPath: ${JSON.stringify(path.join(root, generatedDir, 'catalog.json'))},
        }
        const search = createApiSearchDev(page)
        export default defineConfig({
            base: ${JSON.stringify(base)},
            lang: 'zh-CN',
            locales: { root: { label: '简体中文' }, en: { label: 'English', lang: 'en' } },
            rewrites: { [${JSON.stringify(englishPage)}]: ${JSON.stringify(englishRoute)} },
            srcExclude: ['fragments/**'],
            markdown: { config: md => md.use(createApiPagePlugin(page)) },
            themeConfig: { search: { provider: 'local', options: search.options } },
            vite: { plugins: [search.plugin] },
        })
    `)
    await write(catalogFile, catalog)
    await write(`${generatedDir}/${group.slug}.zh-CN.json`, apiData('zh-CN', chinese))
    await write(englishData, apiData('en', baseline))
    const markdown = '# Example\n\n## Original title\n\n<ComponentApi name="example" />\n'
    const includeMarkup = '\n<!-- @include: @/fragments/description.md -->\n'
    await write('components/example.md', markdown)
    await write(englishPage, markdown + includeMarkup)
    await write(includeFile, `## Included section\n\n${beforeInclude}\n`)
    await write('en/guide.md', `# Guide\n\n${guide}\n`)

    const pageId = `${base}${englishRoute.replace(/\.md$/u, '.html')}`
    const resultId = `${pageId}#${memberId}`
    await t.test('生产构建保留双语本地索引和重写路径', async () => {
        execFileSync(process.execPath, [path.join(path.dirname(vitePressPackage), 'bin/vitepress.js'), 'build', root], {
            cwd: root,
            stdio: 'pipe',
            timeout: buildTimeoutMs,
        })
        const chunks = path.join(root, '.vitepress/dist/assets/chunks')
        const files = await readdir(chunks)
        for (const [locale, term, id] of [
            ['en', baseline, resultId],
            ['root', chinese, `${base}components/example.html#${memberId}`],
        ]) {
            const indexFile = files.find(file => file.startsWith(`@localSearchIndex${locale}.`))
            assert.ok(indexFile, locale)
            const content = await readFile(path.join(chunks, indexFile), 'utf8')
            assert.ok(content.includes(term), term)
            assert.ok(content.includes(id), id)
        }
    })

    const server = await createServer(root, {
        host: '127.0.0.1',
        port: 0,
        watch: { usePolling: true, interval: pollIntervalMs },
    })
    try {
        await server.listen()
        async function code(url: string): Promise<string> {
            const result = await server.transformRequest(url)
            assert.ok(result, url)
            return result.code
        }
        async function waitFor(read: () => boolean | Promise<boolean>, message: () => string) {
            const deadline = Date.now() + watchTimeoutMs
            while (!(await read())) {
                assert.ok(Date.now() < deadline, message())
                await delay(pollIntervalMs)
            }
        }
        async function search(term: string): Promise<string[]> {
            const data = await code(`${entryUrl}en`)
            const index = MiniSearch.loadJSON(JSON.parse(data.slice('export default '.length)), {
                fields: ['title', 'titles', 'text'],
                storeFields: ['title', 'titles'],
            })
            return index.search(term).map(result => result.id)
        }
        async function expectResult(term: string, expected: string[]) {
            await waitFor(async () => {
                const ids = await search(term)
                return ids.length === expected.length && ids.every((id, i) => id === expected[i])
            }, () => `预期搜索 ${term} 返回 ${expected}`)
        }

        const generatedFile = path.join(root, englishData)
        await waitFor(() => server.watcher.getWatched()[path.dirname(generatedFile)]?.includes(path.basename(generatedFile)) ?? false, () => '应监听生成目录')
        assert.match(await code(`/${englishPage}`), /example\.en\.json/u)
        assert.match(await code(`/${englishData}`), new RegExp(baseline, 'u'))
        assert.match(await code(`${entryUrl}en`), new RegExp(baseline, 'u'))
        const defaultIndex = await code(`${entryUrl}root`)
        assert.match(defaultIndex, new RegExp(chinese, 'u'))
        const originalEntry = await code(entryUrl)
        const includeId = `${pageId}#included-section`
        assert.deepEqual(await search(beforeInclude), [includeId])

        for (const [description, expected, previous] of [
            [`${baseline} ${additional}`, additional, undefined],
            [`${baseline} ${replacement}`, replacement, additional],
            [baseline, baseline, replacement],
        ] as const) {
            await delay(watcherWriteIntervalMs)
            await write(englishData, apiData('en', description))
            let matches: boolean[] = []
            await waitFor(async () => {
                const [pageData, exact, stale] = await Promise.all([
                    code(`/${englishData}`),
                    search(expected),
                    previous ? search(previous) : [],
                ])
                matches = [pageData.includes(expected) && (!previous || !pageData.includes(previous)), exact.includes(resultId) && stale.length === 0]
                return matches.every(Boolean)
            }, () => `页面与索引应同步更新 ${expected}，页面与索引命中状态为 ${matches}`)
            assert.deepEqual(await search(expected), [resultId])
            if (previous) assert.deepEqual(await search(previous), [])
            assert.deepEqual(await search(guide), [`${base}en/guide.html#guide`])
            assert.equal(await code(`${entryUrl}root`), defaultIndex)
        }
        const refreshedEntry = await code(entryUrl)
        assert.notEqual(refreshedEntry, originalEntry)
        assert.match(refreshedEntry, /localSearchIndexen\?[^"'\s]*t=/u)
        assert.doesNotMatch(refreshedEntry, /localSearchIndexroot\?[^"'\s]*t=/u)

        await write(includeFile, `## Included section\n\n${afterInclude}\n`)
        await expectResult(afterInclude, [includeId])
        assert.deepEqual(await search(beforeInclude), [])

        await delay(watcherWriteIntervalMs)
        await unlink(generatedFile)
        await expectResult(baseline, [])
        assert.deepEqual(await search(afterInclude), [includeId])
        await delay(watcherWriteIntervalMs)
        await write(englishData, apiData('en', replacement))
        await expectResult(replacement, [resultId])
        await waitFor(async () => (await code(`/${englishData}`)).includes(replacement), () => '生成数据恢复后页面应重新使用数据')

        const edited = `# Example\n\n## Changed title\n\n${changedPageText}\n${includeMarkup}`
        await write(englishPage, edited)
        await expectResult(changedPageText, [`${pageId}#changed-title`])
        assert.deepEqual(await search(replacement), [])
        assert.doesNotMatch(await code(`/${englishPage}`), /example\.en\.json/u)
        assert.deepEqual(await search(afterInclude), [includeId])
        assert.deepEqual(await search('original'), [])

        const addedPageId = `${base}en/reference/new.html`
        const addedMember = `${addedPageId}#${memberId}`
        await write(addedPage, `# Added page\n\n${addedPageText}\n\n<ComponentApi name="example" />\n`)
        await expectResult(addedPageText, [`${addedPageId}#added-page`])
        assert.deepEqual(await search(replacement), [addedMember])
        await unlink(path.join(root, englishPage))
        await expectResult(changedPageText, [])
        assert.deepEqual(await search(afterInclude), [])
        await write(englishData, apiData('en', additional))
        await waitFor(async () => (await code(`/${englishData}`)).includes(additional), () => '生成数据应继续更新')
        await expectResult(additional, [addedMember])
        assert.deepEqual(await search(addedPageText), [`${addedPageId}#added-page`])
        assert.equal(await code(`${entryUrl}root`), defaultIndex)

        await unlink(path.join(root, catalogFile))
        await expectResult(additional, [])
        assert.deepEqual(await search(addedPageText), [`${addedPageId}#added-page`])
        await delay(watcherWriteIntervalMs)
        await write(catalogFile, catalog)
        await expectResult(additional, [addedMember])

        await unlink(path.join(root, addedPage))
        await expectResult(addedPageText, [])
        assert.deepEqual(await search(additional), [])
        await write(englishData, apiData('en', replacement))
        await waitFor(async () => (await code(`/${englishData}`)).includes(replacement), () => '删除引用页后生成文件仍应更新')
        assert.deepEqual(await search(replacement), [])
    } finally {
        await server.close()
        disposeMdItInstance()
    }
})

test('文档开发服务在翻译文件增删后刷新已经加载的页面', async (t) => {
    const root = await mkdtemp(path.join(await realpath(tmpdir()), 'brutx-vitepress-translations-'))
    t.after(() => rm(root, { recursive: true, force: true }))

    async function write(relativePath: string, content: string) {
        const filename = path.join(root, relativePath)
        await mkdir(path.dirname(filename), { recursive: true })
        await writeFile(filename, content)
    }

    await symlink(path.resolve(import.meta.dirname, '../node_modules'), path.join(root, 'node_modules'), 'junction')
    await write('.vitepress/config.ts', `
        import { defineConfig } from 'vitepress'
        import { createSiteTranslations } from ${JSON.stringify(path.join(import.meta.dirname, 'site-translations-dev.ts'))}
        const translations = createSiteTranslations()
        export default defineConfig({
            lang: 'zh-CN',
            base: '/fixture/',
            locales: { root: { label: '简体中文' }, en: { label: 'English', lang: 'en' } },
            markdown: translations.markdown,
            transformPageData: translations.transformPageData,
            vite: { plugins: [translations.plugin] },
        })
    `)
    for (const filename of ['index.md', 'en/index.md', zhArticle, archive]) {
        await write(filename, '# 测试文档')
    }
    await write(enChangelogGuide, '# Changelog')

    const server = await createServer(root, {
        host: '127.0.0.1',
        port: 0,
        watch: { usePolling: true, interval: pollIntervalMs },
    })
    try {
        await server.listen()
        const enGuide = path.dirname(path.join(root, enArticle))
        const isWatchingEnGuide = () => server.watcher.getWatched()[enGuide]?.includes(path.basename(enChangelogGuide))
        const startupDeadline = Date.now() + watchTimeoutMs
        while (!isWatchingEnGuide() && Date.now() < startupDeadline) {
            await delay(pollIntervalMs)
        }
        assert.ok(isWatchingEnGuide(), '英文指南目录应已开始监听')

        async function readPageData(filename: string) {
            const result = await server.transformRequest(`/${filename}`)
            assert.ok(result, filename)
            const serialized = /export const __pageData\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)/u.exec(result.code)?.[1]
            assert.ok(serialized, filename)
            const { frontmatter } = JSON.parse(JSON.parse(serialized)) as {
                frontmatter: { languageMenuTarget: LanguageMenuTarget; head: HeadConfig[] }
            }
            return frontmatter
        }

        async function expectLink(filename: string, target: LanguageMenuTarget) {
            const deadline = Date.now() + watchTimeoutMs
            let data = await readPageData(filename)
            while (JSON.stringify(data.languageMenuTarget) !== JSON.stringify(target) && Date.now() < deadline) {
                await delay(pollIntervalMs)
                data = await readPageData(filename)
            }
            assert.deepEqual(data.languageMenuTarget, target)
            const alternateLanguages = data.head.flatMap(([, attrs]) => attrs.hreflang ? [attrs.hreflang] : [])
            assert.deepEqual(alternateLanguages, target.translated ? ['zh-CN', 'en', 'x-default'] : [])
        }

        const enHome = { path: '/en/', translated: false }
        await expectLink(zhArticle, enHome)
        await expectLink(archive, { path: '/en/guide/changelog.html', translated: false })

        await write(enArticle, '# English article')
        await expectLink(zhArticle, { path: '/en/guide/article.html', translated: true })
        await expectLink(enArticle, { path: '/guide/article.html', translated: true })

        const explicitAnchor = '<span id=\'example\'></span>\n\n<span data-id="unrelated" title=\'id="attribute-content"\'></span>'
        const chinese = '# 测试文档\n\n## 加载状态\n\n## 共享标题 {#shared}\n\n## asChild\n\n' + explicitAnchor
        const english = '# English article\n\n## Loading State\n\n## Shared title {#shared}\n\n## asChild\n\n' + explicitAnchor
        await delay(watcherWriteIntervalMs)
        await write(zhArticle, chinese)
        await write(enArticle, english)
        await expectLink(zhArticle, { path: '/en/guide/article.html', translated: true, anchors: ['shared', 'aschild', 'example'] })
        await expectLink(enArticle, { path: '/guide/article.html', translated: true, anchors: ['shared', 'aschild', 'example'] })
        await delay(watcherWriteIntervalMs)
        await write(enArticle, english.replace('## asChild', '## Other section'))
        await expectLink(zhArticle, { path: '/en/guide/article.html', translated: true, anchors: ['shared', 'example'] })

        await unlink(path.join(root, enArticle))
        await expectLink(zhArticle, enHome)

        await unlink(path.join(root, enChangelogGuide))
        await expectLink(archive, enHome)
        await write(enChangelogGuide, '# Changelog')
        await expectLink(archive, { path: '/en/guide/changelog.html', translated: false })
    } finally {
        await server.close()
    }
})

test('归档站点数据收录启动期间和监听期间出现的版本文件', async (t) => {
    const workspace = await mkdtemp(path.join(await realpath(tmpdir()), 'brutx-vitepress-changelog-'))
    t.after(() => rm(workspace, { recursive: true, force: true }))
    const root = path.join(workspace, 'docs')
    const config = path.join(root, '.vitepress')
    const archiveDir = path.join(root, 'changelog')
    const archivedFile = (version: string) => path.join(archiveDir, `${version}.md`)

    await mkdir(config, { recursive: true })
    await mkdir(archiveDir)
    await symlink(path.resolve(import.meta.dirname, '../node_modules'), path.join(root, 'node_modules'), 'junction')
    await mkdir(archivedFile('v12.0.0'))
    await writeFile(archivedFile('v11..1'), '# 无效版本名')
    await writeFile(archivedFile('v3.9.10'), '# 测试归档')
    await writeFile(archivedFile('v3.9.2'), '# 测试归档')
    await writeFile(path.join(config, 'config.ts'), `
        import { writeFileSync } from 'node:fs'
        import { defineConfig } from 'vitepress'
        import { CHANGELOG_ARCHIVE, createChangelogSidebar } from ${JSON.stringify(path.join(import.meta.dirname, 'changelog-sidebar.ts'))}
        const sidebar = createChangelogSidebar(${JSON.stringify(archiveDir)})
        writeFileSync(${JSON.stringify(archivedFile('v10.2.0'))}, '# 启动期间加入归档')
        export default defineConfig({
            themeConfig: { sidebar: { [CHANGELOG_ARCHIVE]: sidebar.items } },
            vite: { plugins: [sidebar.plugin] },
        })
    `)

    const server = await createServer(root, { watch: { usePolling: true, interval: pollIntervalMs } })
    try {
        async function expectVersions(expected: string[]) {
            const deadline = Date.now() + watchTimeoutMs
            while (true) {
                const module = await server.transformRequest('/@siteData')
                assert.ok(module)
                const versions = [...module.code.matchAll(/\/changelog\/(v[\d.]+)(?=\\?")/gu)].map(match => match[1])
                if (versions.join() === expected.join()) return
                if (Date.now() >= deadline) assert.deepEqual(versions, expected)
                await delay(pollIntervalMs)
            }
        }

        await expectVersions(['v10.2.0', 'v3.9.10', 'v3.9.2'])
        const deadline = Date.now() + watchTimeoutMs
        while (!server.watcher.getWatched()[archiveDir]?.includes('v10.2.0.md')) {
            assert.ok(Date.now() < deadline, '归档目录应已开始监听')
            await delay(pollIntervalMs)
        }

        await rename(archiveDir, path.join(workspace, 'moved-changelog'))
        await expectVersions([])
        await mkdir(archiveDir)
        await writeFile(archivedFile('v11.12.0'), '# 重建目录后加入归档')
        await expectVersions(['v11.12.0'])
    } finally {
        await server.close()
    }
})
