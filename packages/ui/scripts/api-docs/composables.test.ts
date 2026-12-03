import path from 'node:path'
import { expect, it } from 'vitest'
import { API_CONTRACT } from '../../api-contract.js'
import { collectComposableDocs } from './composables.js'
import { collectApiMarkdown } from './markdown.js'

it('为公开调用入口收录独立页面和实际函数声明', () => {
    const packageRoot = path.resolve(import.meta.dirname, '../..')
    const { composables: docs, references } = collectComposableDocs(packageRoot, packageRoot, API_CONTRACT)

    for (const name of ['createTheme', 'provideLocale']) {
        const doc = docs.find(item => (item.slug ?? item.name) === name)
        expect(doc?.exports).toHaveLength(1)
        expect(doc?.exports[0].declarations[0]).toMatch(new RegExp(`^function ${name}\\(`, 'u'))
        expect(doc?.exports[0].importPaths).toContain('brutx-ui-vue/composables')
    }
    expect(docs.some(doc => doc.name === 'useClearableSelection')).toBe(false)

    const markdown = new Map(collectApiMarkdown([], docs, references).map(item => [item.relativePath, item.content]))
    const types = markdown.get('types.md') ?? ''
    for (const [page, type] of [
        ['useCanvasInteraction', 'UseCanvasInteractionOptions'],
        ['useKanban', 'KanbanMoveResult'],
        ['useKanban', 'KanbanChange'],
        ['useLocale', 'LocaleOptions'],
    ]) {
        const signaturePage = markdown.get(`composables/${page}.md`)
        const target = signaturePage?.match(new RegExp(`\\[\`${type}\`\\]\\(\\.\\./types\\.md#([^)]+)\\)`, 'u'))?.[1]
        expect(target).toBeDefined()
        expect(types).toContain(`<a id="${target}"></a>`)
    }
    expect(types).toContain('drawOverlay: (ctx: CanvasRenderingContext2D, width: number, height: number) => void')
    expect(types).toContain("status: 'invalid'; reason: string")
    expect(types).toContain("kind: 'card-move'")
    expect(types).toContain("kind: 'column-move'")
    expect(types).toContain("import type { LocaleOptions } from 'brutx-ui-vue/useLocale'")
    expect(types).toContain("import type { RenderableContent } from 'brutx-ui-vue/dialog'")
    expect(types).not.toContain('import type { UseCanvasInteractionOptions }')
})
