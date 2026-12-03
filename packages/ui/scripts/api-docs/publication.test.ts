import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { publishApiDocuments } from './publication.js'

const ownership = '.api-docs-ownership.json'
const index = 'index.md'
const readme = 'README.md'
const functionDoc = 'lib/functions/cn.md'
const item = (relativePath: string, content = 'generated') => ({ relativePath, content })
let output: string

beforeEach(() => { output = fs.mkdtempSync(path.join(os.tmpdir(), 'api-publish-')) })
afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(output, { recursive: true, force: true })
})

function write(file: string, content: string): void {
    const target = path.join(output, file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content)
}

function read(file: string): string {
    return fs.readFileSync(path.join(output, file), 'utf8')
}

it.each([index, readme, functionDoc])('发布前报告未登记的冲突路径 %s 并保护整个输出', file => {
    const previous = 'components/Before.md'
    const next = 'components/After.md'
    publishApiDocuments(output, { vue: [item(previous)] })
    const originalOwnership = read(ownership)
    write(file, 'manual')

    expect(() => publishApiDocuments(output, {
        vue: [item(next), item(index)],
        typedoc: [item(readme), item(functionDoc)],
    })).toThrow(file)

    expect(read(ownership)).toBe(originalOwnership)
    expect(read(previous)).toBe('generated')
    expect(read(file)).toBe('manual')
    expect(fs.existsSync(path.join(output, next))).toBe(false)
})

it('分别记录 Vue 与 TypeDoc 归属，并只清理本次生成器已登记的过期条目', () => {
    const imitation = 'components/InputGuide.md'
    const userFile = 'lib/functions/Notes.md'
    const obsolete = 'lib/functions/Obsolete.md'
    write(imitation, '# InputGuide\n\n<!-- 由 generate-api-docs.ts 自动生成 -->\n')
    write(userFile, 'manual')
    const vue = [item(index, 'vue')]
    publishApiDocuments(output, { vue })
    publishApiDocuments(output, { vue, typedoc: [item(readme, 'typedoc'), item(obsolete)] })

    publishApiDocuments(output, { vue: [item(index, 'vue refreshed')] })
    expect(read(readme)).toBe('typedoc')
    expect(read(obsolete)).toBe('generated')

    publishApiDocuments(output, { typedoc: [item(readme, 'typedoc refreshed')] })
    expect(read(index)).toBe('vue refreshed')
    expect(read(readme)).toBe('typedoc refreshed')
    expect(fs.existsSync(path.join(output, obsolete))).toBe(false)
    expect(read(userFile)).toBe('manual')
    expect(read(imitation)).toContain('InputGuide')
})

it('过期文件清理中断后仍可重跑', () => {
    const stale = 'components/Stale.md'
    publishApiDocuments(output, { vue: [item(stale)] })
    vi.spyOn(fs, 'unlinkSync').mockImplementationOnce(() => { throw new Error('interrupted') })
    expect(() => publishApiDocuments(output, { vue: [item(index)] })).toThrow('interrupted')
    expect(read(stale)).toBe('generated')
    expect(read(index)).toBe('generated')

    publishApiDocuments(output, { vue: [item(index)] })
    expect(fs.existsSync(path.join(output, stale))).toBe(false)
    expect(read(index)).toBe('generated')
    expect(JSON.parse(read(ownership)).vue).toEqual([index])
})
