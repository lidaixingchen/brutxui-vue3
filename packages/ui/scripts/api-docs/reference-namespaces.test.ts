import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ApiContract } from 'brutx-shared-vue/api-contract'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { collectComposableDocs } from './composables.js'
import { collectApiMarkdown } from './markdown.js'
import { generateTypeDoc } from './typedoc.js'

const GENERATION_TIMEOUT_MS = 60_000
const packageRoot = path.resolve(import.meta.dirname, '../..')
const contract = {
    entries: [{
        id: 'composables',
        subpath: './composables',
        kind: 'composable',
        moduleIds: [],
        exports: [{ source: './useFixture', sourceName: 'useFixture', publicName: 'useFixture', kind: 'value' }],
    }],
    modules: [],
    registry: [],
} satisfies ApiContract
let fixtureRoot: string

beforeAll(() => {
    fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'api-namespaces-'))
    fs.writeFileSync(path.join(fixtureRoot, 'package.json'), JSON.stringify({ name: 'brutx-ui-vue' }))
    fs.writeFileSync(path.join(fixtureRoot, 'tsconfig.typedoc.json'), JSON.stringify({
        compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', types: [], strict: true },
        include: ['src/**/*.ts'],
    }))
    fs.copyFileSync(path.join(packageRoot, 'typedoc.json'), path.join(fixtureRoot, 'typedoc.json'))
    const sourceDir = path.join(fixtureRoot, 'src/composables')
    fs.mkdirSync(sourceDir, { recursive: true })
    fs.writeFileSync(path.join(sourceDir, 'useFixture.ts'), `
        namespace Left {
            export interface Item { left: 'left' }
        }
        namespace Left {
            export interface Item { merged: true }
        }
        namespace Right {
            export interface Item { right: 'right' }
        }
        type ResultAlias = Right.Item
        export function useFixture(a: Left.Item): Right.Item
        export function useFixture(a: Left.Item, overload: true): ResultAlias
        export function useFixture(_a: Left.Item, _overload?: true): Right.Item {
            return { right: 'right' }
        }
    `)
})

afterAll(() => {
    fs.rmSync(fixtureRoot, { recursive: true, force: true })
})

it('Vue Markdown 按声明身份链接同文件命名空间中的同名类型', () => {
    const result = collectComposableDocs(fixtureRoot, fixtureRoot, contract)
    const outputs = new Map(collectApiMarkdown([], result.composables, result.references)
        .map(({ relativePath, content }) => [relativePath, content]))
    const signature = outputs.get('composables/useFixture.md') ?? ''
    const definitions = outputs.get('types.md') ?? ''
    expect(signature).toContain('function useFixture(a: Left.Item): Right.Item')
    expect(signature).toContain('function useFixture(a: Left.Item, overload: true): ResultAlias')
    const leftAnchor = signature.match(/\[`Left\.Item`\]\(\.\.\/types\.md#([^)]+)\)/u)?.[1]
    const rightAnchor = signature.match(/\[`Right\.Item`\]\(\.\.\/types\.md#([^)]+)\)/u)?.[1]
    expect(leftAnchor).toBeDefined()
    expect(rightAnchor).toBeDefined()
    expect(leftAnchor).not.toBe(rightAnchor)
    expect(definitions).toContain(`<a id="${leftAnchor}"></a>\n\n### Left.Item`)
    expect(definitions).toContain(`<a id="${rightAnchor}"></a>\n\n### Right.Item`)
    expect(result.references.size).toBe(3)
    const left = [...result.references.values()].find(reference => reference.name === 'Left.Item')
    expect(left?.text).toContain("left: 'left'")
    expect(left?.text).toContain('merged: true')
    expect(left?.text).not.toContain("right: 'right'")
    const right = [...result.references.values()].find(reference => reference.name === 'Right.Item')
    expect(right?.text).toContain("right: 'right'")
    const alias = [...result.references.values()].find(reference => reference.name === 'ResultAlias')
    expect(alias?.dependencies).toEqual([right?.id])
})

it('TypeDoc 为两种同名类型分别生成定义和实际签名链接', { timeout: GENERATION_TIMEOUT_MS }, async () => {
    const output = path.join(fixtureRoot, 'typedoc-out')
    await generateTypeDoc(fixtureRoot, contract, output)

    const signaturePath = path.join(output, 'composables/functions/useFixture.md')
    const signature = fs.readFileSync(signaturePath, 'utf8')
    const linkedType = (pagePath: string, page: string, name: string) => {
        const link = [...page.matchAll(/\[`([^`]+)`\]\(([^)]+)\)/gu)].find(([, label]) => label === name)
        if (!link) throw new Error(`未找到类型链接 ${name}`)
        const linkedPath = path.resolve(path.dirname(pagePath), link[2])
        return { linkedPath, content: fs.readFileSync(linkedPath, 'utf8') }
    }
    expect(signature.match(/^> \*\*useFixture\*\*/gmu)).toHaveLength(2)
    const left = linkedType(signaturePath, signature, 'Left.Item')
    const right = linkedType(signaturePath, signature, 'Right.Item')
    expect(left.linkedPath).not.toBe(right.linkedPath)
    expect(left.content).toContain('**left**:')
    expect(left.content).toContain('**merged**:')
    expect(left.content).not.toContain('**right**:')
    expect(right.content).toContain('**right**:')
    const alias = linkedType(signaturePath, signature, 'ResultAlias')
    expect(linkedType(alias.linkedPath, alias.content, 'Right.Item').linkedPath).toBe(right.linkedPath)
})
