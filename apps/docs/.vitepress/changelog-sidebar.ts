import { readdirSync, type Dirent } from 'node:fs'
import path from 'node:path'
import type { DefaultTheme, UserConfig } from 'vitepress'

type VitePlugin = Extract<NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number], { name: string }>

export const CHANGELOG_ARCHIVE = '/changelog/'
const archiveVersionFile = /^v\d+\.\d+\.\d+\.md$/u

function generateChangelogSidebar(directory: string): DefaultTheme.SidebarItem[] {
    let entries: Dirent[]
    try {
        entries = readdirSync(directory, { withFileTypes: true })
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
        throw error
    }

    const versions = entries
        .filter(entry => entry.isFile() && archiveVersionFile.test(entry.name))
        .map(entry => {
            const version = path.basename(entry.name, '.md')
            const [major, minor, patch] = version.slice(1).split('.').map(Number)
            return { version, major, minor, patch }
        })
        .sort((a, b) => b.major - a.major || b.minor - a.minor || b.patch - a.patch)

    const groups = new Map<number, DefaultTheme.SidebarItem & { items: DefaultTheme.SidebarItem[] }>()
    const currentMajor = versions[0]?.major
    for (const { version, major } of versions) {
        let group = groups.get(major)
        if (!group) {
            group = { text: `v${major}.x`, collapsed: major !== currentMajor, items: [] }
            groups.set(major, group)
        }
        group.items.push({ text: version, link: `${CHANGELOG_ARCHIVE}${version}` })
    }

    return [{ text: '归档版本', link: CHANGELOG_ARCHIVE }, ...groups.values()]
}

export function createChangelogSidebar(directory: string) {
    const items = generateChangelogSidebar(directory)
    const plugin: VitePlugin = {
        name: 'brutx:refresh-changelog-sidebar',
        apply: 'serve',
        configureServer(server) {
            function synchronize() {
                // 原位更新 VitePress 站点数据引用，供热更新和重新载入共用。
                items.splice(0, items.length, ...generateChangelogSidebar(directory))
                const module = server.moduleGraph.getModuleById('/@siteData')
                if (module) void server.reloadModule(module)
            }

            function refresh(file: string) {
                if (archiveVersionFile.test(path.relative(directory, file))) synchronize()
            }

            // 启动扫描期间的文件可能被当作初始文件，监听就绪后补读目录。
            server.watcher.on('add', refresh).on('unlink', refresh).once('ready', synchronize)
            synchronize()
        },
    }
    return { items, plugin }
}
