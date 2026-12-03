import fs from 'node:fs'
import path from 'node:path'
import { assertUniqueGeneratedOutputs, writeGeneratedOutputs, type GeneratedOutput } from 'brutx-shared-vue/generation'

const OWNERS = ['vue', 'typedoc'] as const
const OWNERSHIP_FILE = '.api-docs-ownership.json'
const OWNERSHIP_VERSION = 1
const JSON_INDENT = 2
type Owner = typeof OWNERS[number]
type Ownership = Record<Owner, string[]>
type Candidates = Partial<Record<Owner, readonly GeneratedOutput[]>>

function conflict(output: string, paths: readonly string[]): Error {
    return new Error([
        'API_MARKDOWN_PATH_CONFLICT',
        ...paths.map(relativePath => path.join(output, relativePath)),
        '请将冲突文件或目录移到其他位置后重试。已有文档目录可以整体移到其他位置，再重新生成并迁回手写文件。',
    ].join('\n'))
}

function isOutputPath(relativePath: unknown): relativePath is string {
    return typeof relativePath === 'string'
        && relativePath !== OWNERSHIP_FILE
        && !relativePath.includes('\\')
        && relativePath.split('/').every(segment => segment && segment !== '..' && segment !== '.')
        && path.win32.parse(relativePath).root === ''
}

function readOwnership(output: string): Ownership {
    const file = path.join(output, OWNERSHIP_FILE)
    const stat = fs.lstatSync(file, { throwIfNoEntry: false })
    if (!stat) return { vue: [], typedoc: [] }
    if (!stat.isFile()) throw conflict(output, [OWNERSHIP_FILE])

    try {
        const contents = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Ownership> & { version?: unknown }
        const { version, vue, typedoc } = contents
        if (version !== OWNERSHIP_VERSION || !Array.isArray(vue) || !Array.isArray(typedoc)
            || !vue.every(isOutputPath) || !typedoc.every(isOutputPath)) throw new Error('无效的归属清单')
        const paths = [...vue, ...typedoc]
        if (paths.length !== new Set(paths).size) throw new Error('归属清单包含重复路径')
        return { vue, typedoc }
    } catch (cause) {
        throw new Error(`API_MARKDOWN_OWNERSHIP_INVALID ${file}\n请从有效的归属清单恢复，或移开输出目录后重新生成。`, { cause })
    }
}

function writeOwnership(ownership: Ownership): GeneratedOutput {
    return {
        relativePath: OWNERSHIP_FILE,
        content: `${JSON.stringify({ version: OWNERSHIP_VERSION, ...ownership }, null, JSON_INDENT)}\n`,
    }
}

function inspectPath(output: string, relativePath: string): { conflict?: string; file?: string } {
    const segments = relativePath.split('/')
    const leaf = segments.pop()!
    let directory = output
    for (const segment of segments) {
        directory = path.join(directory, segment)
        const stat = fs.lstatSync(directory, { throwIfNoEntry: false })
        if (!stat) return {}
        if (!stat.isDirectory()) return { conflict: path.relative(output, directory) }
    }
    const file = path.join(directory, leaf)
    const stat = fs.lstatSync(file, { throwIfNoEntry: false })
    if (!stat) return {}
    return stat.isFile() ? { file } : { conflict: relativePath }
}

export function publishApiDocuments(output: string, candidates: Candidates): void {
    const destination = fs.lstatSync(output, { throwIfNoEntry: false })
    if (destination && !destination.isDirectory()) throw conflict(output, ['.'])

    const previous = readOwnership(output)
    const next = { ...previous }
    const pending = { ...previous }
    const outputs = OWNERS.flatMap(owner => candidates[owner] ?? [])
    assertUniqueGeneratedOutputs(outputs)
    const conflicts = new Set<string>()
    const stale: string[] = []

    for (const owner of OWNERS) {
        const batch = candidates[owner]
        if (!batch) continue
        const owned = new Set(previous[owner])
        const otherOwner = owner === 'vue' ? 'typedoc' : 'vue'
        const reserved = new Set(previous[otherOwner])
        const paths = batch.map(({ relativePath }) => relativePath)
        next[owner] = paths.sort()
        pending[owner] = [...new Set([...owned, ...paths])].sort()

        for (const relativePath of paths) {
            if (!isOutputPath(relativePath)) throw new Error(`API_MARKDOWN_OUTPUT_INVALID ${relativePath}`)
            const existing = inspectPath(output, relativePath)
            if (existing.conflict) conflicts.add(existing.conflict)
            else if (reserved.has(relativePath) || (existing.file && !owned.has(relativePath))) conflicts.add(relativePath)
        }

        const desired = new Set(paths)
        for (const relativePath of owned) {
            if (desired.has(relativePath)) continue
            const existing = inspectPath(output, relativePath)
            if (existing.conflict) conflicts.add(existing.conflict)
            else if (existing.file) stale.push(existing.file)
        }
    }

    if (conflicts.size > 0) throw conflict(output, [...conflicts].sort())

    // 先登记待发布路径。若发布中断，重跑仍可识别已经写入的文件及尚未清理的旧文件。
    writeGeneratedOutputs(output, [writeOwnership(pending), ...outputs])
    for (const file of stale) fs.unlinkSync(file)
    writeGeneratedOutputs(output, [writeOwnership(next)])
}
