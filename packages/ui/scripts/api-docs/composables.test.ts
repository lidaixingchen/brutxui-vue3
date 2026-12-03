import path from 'node:path'
import { expect, it } from 'vitest'
import { API_CONTRACT } from '../../api-contract.js'
import { collectComposableDocs } from './composables.js'

it('为公开调用入口收录独立页面和实际函数声明', () => {
    const packageRoot = path.resolve(import.meta.dirname, '../..')
    const docs = collectComposableDocs(packageRoot, API_CONTRACT)

    for (const name of ['createTheme', 'provideLocale']) {
        const doc = docs.find(item => (item.slug ?? item.name) === name)
        expect(doc?.exports).toHaveLength(1)
        expect(doc?.exports[0].declarations[0]).toMatch(new RegExp(`^function ${name}\\(`, 'u'))
        expect(doc?.exports[0].importPaths).toContain('brutx-ui-vue/composables')
    }
    expect(docs.some(doc => doc.name === 'useClearableSelection')).toBe(false)
})
