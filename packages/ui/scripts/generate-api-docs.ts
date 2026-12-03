import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withGenerateLock, type GeneratedOutput } from 'brutx-shared-vue/generation'
import { API_CONTRACT } from '../api-contract.js'
import { collectComposableDocs } from './api-docs/composables.js'
import { collectApiMarkdown, createComponentDoc } from './api-docs/markdown.js'
import { publishApiDocuments } from './api-docs/publication.js'
import { collectDocumentedComponentApi } from './generate-component-api.js'

const REPOSITORY_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const PACKAGE_ROOT = path.join(REPOSITORY_ROOT, 'packages/ui')
const OUTPUT_DIRECTORY = path.join(PACKAGE_ROOT, 'docs/api')
const VUE_ONLY = '--skip-typedoc'
const TYPEDOC_ONLY = '--typedoc-only'

function collectTypeDocOutput(root: string, directory = root): GeneratedOutput[] {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name)
        if (entry.isDirectory()) return collectTypeDocOutput(root, file)
        if (!entry.isFile() || !file.endsWith('.md')) throw new Error(`API_TYPEDOC_OUTPUT_INVALID ${file}`)
        return [{ relativePath: path.relative(root, file).split(path.sep).join('/'), content: fs.readFileSync(file, 'utf8') }]
    })
}

function runTypeDoc(): GeneratedOutput[] {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-typedoc-'))
    const options = { cwd: PACKAGE_ROOT, stdio: 'inherit' } as const
    const args = ['exec', 'typedoc', '--out', staging]
    try {
        if (process.platform === 'win32') {
            execFileSync('cmd', ['/c', 'pnpm', ...args], options)
        } else {
            execFileSync('pnpm', args, options)
        }
        const outputs = collectTypeDocOutput(staging)
        if (outputs.length === 0) throw new Error('API_TYPEDOC_OUTPUT_EMPTY，未生成 Markdown 文件')
        return outputs
    } finally {
        fs.rmSync(staging, { recursive: true, force: true })
    }
}

async function collectVueOutput(): Promise<GeneratedOutput[]> {
    const { groups } = await collectDocumentedComponentApi(REPOSITORY_ROOT, { includeAllComponents: true })
    const entries = new Map(API_CONTRACT.entries.map(entry => [entry.id, entry]))
    const components = groups.filter(group => group.locale === 'zh-CN')
        .flatMap(group => group.components.map(component => createComponentDoc(component, group.id, {
            root: REPOSITORY_ROOT,
            entry: entries.get(group.id),
        })))
    return collectApiMarkdown(components, collectComposableDocs(PACKAGE_ROOT, API_CONTRACT))
}

async function main(): Promise<void> {
    const mode = process.argv[2]
    if (process.argv.length > 3 || (mode && mode !== VUE_ONLY && mode !== TYPEDOC_ONLY)) {
        throw new Error('API_MARKDOWN_ARGUMENT_INVALID')
    }
    const vue = mode === TYPEDOC_ONLY ? undefined : await collectVueOutput()
    const typedoc = mode === VUE_ONLY ? undefined : runTypeDoc()
    await withGenerateLock({ packageName: 'brutx-ui-api-docs', cacheDir: path.join(PACKAGE_ROOT, 'node_modules/.cache') }, () => {
        publishApiDocuments(OUTPUT_DIRECTORY, { vue, typedoc })
    })
    console.log(`API Markdown 已生成，共 ${(vue?.length ?? 0) + (typedoc?.length ?? 0)} 个文件`)
}

main().catch(error => {
    console.error('API Markdown 生成失败', error)
    process.exitCode = 1
})
