import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type UserConfig } from 'vitepress'
import tailwindcss from '@tailwindcss/vite'
import { createApiPagePlugin } from './api-page'
import { createApiSearchDev } from './api-search-dev'
import { generateComponentsSidebar, generateBlocksSidebar } from './theme/lib/sidebar-generator'
import { CHANGELOG_GUIDE, DOCS_CANONICAL_ROOT, createDocsSitePaths } from './site-paths'
import { docsPageCanonical, docsPagePath } from './site-translations'
import { createSiteTranslations } from './site-translations-dev'
import { markdownTables } from './markdown-tables'

const sitePaths = createDocsSitePaths(Boolean(process.env.VERCEL))
const siteTranslations = createSiteTranslations()
const languageMenuPlugin = {
    name: 'brutx:language-menu',
    enforce: 'pre',
    resolveId(source, importer) {
        // 默认主题的桌面、窄屏和移动菜单共用这个 composable。
        if (source === '../composables/langs' && importer?.includes('/vitepress/dist/client/theme-default/components/')) {
            return path.resolve(import.meta.dirname, 'theme/lib/language-menu.ts')
        }
    },
} satisfies NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number]

const apiPageOptions = {
    catalogPath: path.resolve(import.meta.dirname, 'api-generated/catalog.json'),
    generatedDir: path.resolve(import.meta.dirname, 'api-generated'),
    docsRoot: path.resolve(import.meta.dirname, '..'),
}
const apiSearch = createApiSearchDev(apiPageOptions)
const apiSearchExcerptsPlugin = {
    name: 'brutx:api-search-excerpts',
    enforce: 'pre',
    transform(source, id) {
        if (!id.endsWith('/vitepress/dist/client/theme-default/components/VPLocalSearchBox.vue')) return

        // VitePress 在独立的 Vue 应用中渲染搜索摘要，可在挂载前接入 API 成员摘要。
        const script = '<script lang="ts" setup>'
        const mount = 'app.mount(div)'
        if (!source.includes(script) || !source.includes(mount)) {
            this.error('VitePress 本地搜索组件缺少摘要应用的挂载入口')
        }
        const excerptModule = JSON.stringify(path.resolve(import.meta.dirname, 'theme/lib/api-search-excerpts.ts'))
        return source
            .replace(script, `${script}\nimport { installApiSearchExcerpts } from ${excerptModule}`)
            .replace(mount, `installApiSearchExcerpts(app, map)\n        ${mount}`)
    },
} satisfies NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number]

/**
 * 扫描 apps/docs/changelog/ 目录，按 major 版本分组生成侧边栏。
 * 归档版本增长时自动更新，无需手动维护。
 */
function generateChangelogSidebar(): any[] {
    const changelogDir = path.resolve(import.meta.dirname, '../changelog')
    if (!fs.existsSync(changelogDir)) return []

    const files = fs
        .readdirSync(changelogDir)
        .filter((f) => /^v[\d.]+\.md$/.test(f))
        .map((f) => f.replace(/\.md$/, ''))
        .sort((a, b) => {
            const parse = (v: string) => v.slice(1).split('.').map(Number)
            const [aM, aMin, aP] = parse(a)
            const [bM, bMin, bP] = parse(b)
            return bM - aM || bMin - aMin || bP - aP
        })

    const groups = new Map<number, string[]>()
    for (const file of files) {
        const major = Number(file.slice(1).split('.')[0])
        if (!groups.has(major)) groups.set(major, [])
        groups.get(major)!.push(file)
    }

    const result: any[] = [
        {
            text: '归档版本',
            link: '/changelog/',
        },
    ]

    // 当前 major（最大值）展开，更早的折叠
    const currentMajor = Math.max(...groups.keys())
    for (const [major, items] of [...groups.entries()].sort((a, b) => b[0] - a[0])) {
        result.push({
            text: `v${major}.x`,
            collapsed: major !== currentMajor,
            items: items.map((file) => ({
                text: file,
                link: `/changelog/${file}`,
            })),
        })
    }

    return result
}

export default defineConfig({
    lang: 'zh-CN',
    markdown: {
        ...siteTranslations.markdown,
        config(md) {
            md.use(createApiPagePlugin(apiPageOptions)).use(markdownTables)
        },
    },
    title: 'BrutxUI',
    locales: {
        root: {
            label: '简体中文',
            themeConfig: {
                outline: {
                    label: '本页目录',
                    level: [2, 3],
                },
                lastUpdated: {
                    text: '最后更新于',
                },
                docFooter: {
                    prev: '上一页',
                    next: '下一页',
                },
                darkModeSwitchLabel: '外观',
                sidebarMenuLabel: '菜单',
                returnToTopLabel: '回到顶部',
            },
        },
        en: {
            label: 'English',
            lang: 'en',
            title: 'BrutxUI',
            description: 'Neo-Brutalism Vue 3 Component Library',
            themeConfig: {
                outline: { label: 'On this page', level: [2, 3] },
                lastUpdated: { text: 'Last updated' },
                docFooter: { prev: 'Previous', next: 'Next' },
                darkModeSwitchLabel: 'Appearance',
                sidebarMenuLabel: 'Menu',
                returnToTopLabel: 'Back to top',
                nav: [
                    { text: 'Guide', link: '/en/guide/getting-started' },
                    { text: 'Components', link: '/en/components/' },
                    { text: 'Blocks', link: '/en/blocks/' },
                    { text: 'Changelog', link: `/en${CHANGELOG_GUIDE}` },
                    { text: 'GitHub', link: 'https://github.com/lidaixingchen/brutxui-vue3' },
                ],
                sidebar: {
                    '/en/guide/': [
                        { text: 'Getting Started', link: '/en/guide/getting-started' },
                        {
                            text: 'Installation',
                            items: [
                                { text: 'Vite', link: '/en/guide/installation-vite' },
                                { text: 'Manual', link: '/en/guide/installation-manual' },
                            ],
                        },
                        { text: 'CLI', link: '/en/guide/cli' },
                        { text: 'Theme & Tokens', link: '/en/guide/theme' },
                        { text: 'Theme Playground', link: '/en/guide/theme-playground' },
                        { text: 'Internationalization', link: '/en/guide/locale' },
                        { text: 'AI Integration', link: '/en/guide/ai' },
                        {
                            text: 'Advanced',
                            items: [
                                {
                                    text: 'Best Practices',
                                    items: [
                                        { text: 'Overview', link: '/en/guide/best-practices' },
                                        { text: 'Component Usage', link: '/en/guide/best-practices/component-usage' },
                                        { text: 'Styling & Customization', link: '/en/guide/best-practices/styling' },
                                        { text: 'Accessibility', link: '/en/guide/best-practices/accessibility' },
                                        { text: 'Performance', link: '/en/guide/best-practices/performance' },
                                    ],
                                },
                                { text: 'Supply Chain Security', link: '/en/guide/security' },
                                { text: 'FAQ', link: '/en/guide/faq' },
                                { text: 'Migration Guide', link: '/en/guide/migration' },
                                { text: 'Changelog', link: `/en${CHANGELOG_GUIDE}` },
                                { text: 'Contributing', link: '/en/guide/contributing' },
                            ],
                        },
                    ],
                    '/en/components/': generateComponentsSidebar('en'),
                    '/en/blocks/': generateBlocksSidebar('en'),
                },
                search: {
                    provider: 'local',
                    options: {
                        ...apiSearch.options,
                        translations: {
                            button: { buttonText: 'Search docs', buttonAriaLabel: 'Search docs' },
                            modal: {
                                displayDetails: 'Display details',
                                resetButtonTitle: 'Reset search',
                                backButtonTitle: 'Go back',
                                noResultsText: 'No results found',
                                footer: { selectText: 'Select', navigateText: 'Navigate', closeText: 'Close' },
                            },
                        },
                    },
                },
                socialLinks: [
                    { icon: 'github', link: 'https://github.com/lidaixingchen/brutxui-vue3' },
                ],
                footer: {
                    message: 'Brute force builds.',
                    copyright: `© ${new Date().getFullYear()} BrutxUI · MIT License`,
                },
                editLink: {
                    pattern: 'https://github.com/lidaixingchen/brutxui-vue3/edit/main/apps/docs/:path',
                    text: 'Edit this page on GitHub',
                },
            },
        },
    },
    description: 'Neo-Brutalism 风格 Vue 3 组件库',
    base: sitePaths.base,
    lastUpdated: spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0,
    sitemap: {
        hostname: DOCS_CANONICAL_ROOT,
    },
    head: [
        ['link', { rel: 'icon', type: 'image/svg+xml', href: sitePaths.favicon }],
        ['meta', { name: 'theme-color', content: '#FF6B6B' }],
        ['meta', { property: 'og:type', content: 'website' }],
        ['meta', { property: 'og:title', content: 'BrutxUI' }],
        ['meta', { property: 'og:image', content: 'https://lidaixingchen.github.io/brutxui-vue3/og-image.svg' }],
        ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
        ['meta', { name: 'twitter:title', content: 'BrutxUI' }],
        ['meta', { name: 'twitter:image', content: 'https://lidaixingchen.github.io/brutxui-vue3/og-image.svg' }],
        ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
        ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
        ['link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700;900&display=swap' }],
        ['link', { rel: 'manifest', href: sitePaths.manifest }],
    ],
    transformPageData: siteTranslations.transformPageData,
    transformHead({ page, siteConfig, title, description }) {
        const canonicalUrl = docsPageCanonical(docsPagePath(page, siteConfig.cleanUrls))

        return [
            // OG / Twitter meta
            ['meta', { property: 'og:url', content: canonicalUrl }],
            ['meta', { property: 'og:description', content: description }],
            ['meta', { name: 'twitter:description', content: description }],
            // JSON-LD 结构化数据
            [
                'script',
                { type: 'application/ld+json' },
                JSON.stringify({
                    '@context': 'https://schema.org',
                    '@type': 'SoftwareSourceCode',
                    name: title,
                    description,
                    url: canonicalUrl,
                    codeRepository: 'https://github.com/lidaixingchen/brutxui-vue3',
                    programmingLanguage: 'Vue',
                    license: 'MIT',
                    author: {
                        '@type': 'Person',
                        name: 'lidaixingchen',
                        url: 'https://github.com/lidaixingchen',
                    },
                }),
            ],
        ]
    },
    themeConfig: {
        logo: '/favicon.svg',
        nav: [
            { text: '指南', link: '/guide/getting-started' },
            { text: '组件', link: '/components/' },
            { text: '区块与模板', link: '/blocks/' },
            { text: '更新日志', link: CHANGELOG_GUIDE },
            {
                text: 'GitHub',
                link: 'https://github.com/lidaixingchen/brutxui-vue3',
            },
        ],
        sidebar: {
            '/guide/': [
                {
                    text: '快速开始',
                    link: '/guide/getting-started',
                },
                {
                    text: '安装',
                    items: [
                        { text: 'Vite', link: '/guide/installation-vite' },
                        { text: '手动安装', link: '/guide/installation-manual' },
                    ],
                },
                {
                    text: 'CLI 工具',
                    link: '/guide/cli',
                },
                {
                    text: '主题与令牌',
                    link: '/guide/theme',
                },
                {
                    text: '主题实验室',
                    link: '/guide/theme-playground',
                },
                {
                    text: '图表设计范式',
                    link: '/guide/neobrutalist-charts',
                },
                {
                    text: '国际化',
                    link: '/guide/locale',
                },
                {
                    text: 'AI 集成',
                    link: '/guide/ai',
                },
                {
                    text: '进阶',
                    items: [
                        {
                            text: '最佳实践',
                            items: [
                                { text: '概览', link: '/guide/best-practices' },
                                { text: '组件使用规范', link: '/guide/best-practices/component-usage' },
                                { text: '样式定制指南', link: '/guide/best-practices/styling' },
                                { text: '可访问性指南', link: '/guide/best-practices/accessibility' },
                                { text: '性能优化建议', link: '/guide/best-practices/performance' },
                            ],
                        },
                        { text: '供应链安全与合规', link: '/guide/security' },
                        { text: '常见问题', link: '/guide/faq' },
                        { text: '迁移指南', link: '/guide/migration' },
                        { text: '版本历史', link: CHANGELOG_GUIDE },
                        { text: '贡献指南', link: '/guide/contributing' },
                    ],
                },
            ],
            '/components/': generateComponentsSidebar('zh'),
            '/blocks/': generateBlocksSidebar('zh'),
            '/changelog/': generateChangelogSidebar(),
        },
        search: {
            provider: 'local',
            options: {
                ...apiSearch.options,
                translations: {
                    button: {
                        buttonText: '搜索文档',
                        buttonAriaLabel: '搜索文档',
                    },
                    modal: {
                        displayDetails: '显示详情',
                        resetButtonTitle: '清除查询条件',
                        backButtonTitle: '返回',
                        noResultsText: '无法找到相关结果',
                        footer: {
                            selectText: '选择',
                            navigateText: '切换',
                            closeText: '关闭',
                        },
                    },
                },
            },
        },
        socialLinks: [
            { icon: 'github', link: 'https://github.com/lidaixingchen/brutxui-vue3' },
        ],
        footer: {
            message: '蛮力铸就。',
            copyright: `© ${new Date().getFullYear()} BrutxUI · MIT License`,
        },
        editLink: {
            pattern: 'https://github.com/lidaixingchen/brutxui-vue3/edit/main/apps/docs/:path',
            text: '在 GitHub 上编辑此页',
        },
    },
    vite: {
        // @ts-expect-error VitePress 1.x PluginOption 类型与 Vite 8 不兼容 (TS2322)
        plugins: [tailwindcss(), languageMenuPlugin, siteTranslations.plugin, apiSearch.plugin, apiSearchExcerptsPlugin],
        resolve: {
            alias: {
                '@': import.meta.dirname,
            },
        },
    },
})
