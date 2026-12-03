import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { API_CONTRACT } from '../../api-contract.js'
import { generateTypeDoc } from './typedoc.js'

const GENERATION_TIMEOUT_MS = 60_000

it('TypeDoc 从 npm 契约生成工具分类并链接签名依赖', { timeout: GENERATION_TIMEOUT_MS }, async () => {
    const packageRoot = path.resolve(import.meta.dirname, '../..')
    const output = fs.mkdtempSync(path.join(os.tmpdir(), 'api-typedoc-'))
    const read = (file: string) => fs.readFileSync(path.join(output, file), 'utf8')
    try {
        await generateTypeDoc(packageRoot, API_CONTRACT, output)

        expect(read('utilities/functions/cn.md')).toContain("import { cn } from 'brutx-ui-vue'")
        expect(read('utilities/functions/mountOverlay.md')).toContain("import { mountOverlay } from 'brutx-ui-vue'")
        expect(read('utilities/README.md')).not.toContain('brutx-ui-vue/lib')
        for (const file of ['functions/hasSlotContent.md', 'variables/EMAIL_REGEX.md', 'variables/TWO_DIGIT_YEAR_PIVOT.md']) {
            expect(fs.existsSync(path.join(output, 'utilities', file))).toBe(false)
        }
        expect(read('referenced-types/type-aliases/RenderableContent.md')).toContain("import type { RenderableContent } from 'brutx-ui-vue/dialog'")

        const canvasOptions = 'referenced-types/interfaces/UseCanvasInteractionOptions.md'
        expect(read('composables/functions/useCanvasInteraction.md')).toContain(`(../../${canvasOptions})`)
        expect(read(canvasOptions)).toContain('**drawOverlay**:')
        expect(read(canvasOptions)).not.toContain('import type { UseCanvasInteractionOptions }')
        const kanbanResult = 'referenced-types/type-aliases/KanbanMoveResult.md'
        expect(read('composables/interfaces/UseKanbanReturn.md')).toContain(`(../../${kanbanResult})`)
        expect(read(kanbanResult)).toContain('](KanbanChange.md)')
        expect(read(kanbanResult)).toMatch(/"moved".*"unchanged".*"invalid"/u)
        expect(read('referenced-types/interfaces/KanbanCardMoveChange.md')).toContain('"card-move"')
        expect(read('referenced-types/interfaces/KanbanColumnMoveChange.md')).toContain('"column-move"')
    } finally {
        fs.rmSync(output, { recursive: true, force: true })
    }
})
