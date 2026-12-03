import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { API_CONTRACT } from '../api-contract.js'
import { collectComposableDocs } from './api-docs/composables.js'
import { createComponentDoc, writeApiMarkdown } from './api-docs/markdown.js'
import { collectDocumentedComponentApi } from './generate-component-api.js'

const REPOSITORY_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const PACKAGE_ROOT = path.join(REPOSITORY_ROOT, 'packages/ui')
const OUTPUT_DIRECTORY = path.join(PACKAGE_ROOT, 'docs/api')

function runTypeDoc(): void {
    const options = { cwd: PACKAGE_ROOT, stdio: 'inherit' } as const
    const args = ['exec', 'typedoc', '--cleanOutputDir', 'false']
    if (process.platform === 'win32') {
        execFileSync('cmd', ['/c', 'pnpm', ...args], options)
    } else {
        execFileSync('pnpm', args, options)
    }
}

async function main(): Promise<void> {
    const { groups } = await collectDocumentedComponentApi(REPOSITORY_ROOT, { includeAllComponents: true })
    const components = groups.filter(group => group.locale === 'zh-CN')
        .flatMap(group => group.components.map(component => createComponentDoc(component, group.id, {
            root: REPOSITORY_ROOT,
            entry: API_CONTRACT.entries.find(entry => entry.id === group.id),
        })))
    const composables = collectComposableDocs(PACKAGE_ROOT, API_CONTRACT)
    if (!process.argv.includes('--skip-typedoc')) runTypeDoc()
    writeApiMarkdown(OUTPUT_DIRECTORY, components, composables)
    console.log(`API Markdown 已生成，共 ${components.length} 个组件、${composables.length} 个组合式函数页面`)
}

main().catch(error => {
    console.error('API Markdown 生成失败', error)
    process.exitCode = 1
})
