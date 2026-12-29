import { expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { userEvent } from 'vitest/browser'
import { mount } from '@/test/browser-mount'
import TreeSelect from '@/components/tree-select/TreeSelect.vue'
import TreeView from '@/components/tree-view/TreeView.vue'
import '../../dist/styles.css'

const narrowWidth = '144px'
const largeFontSize = '24px'
const nodes = [{
    id: 'root', label: '库', children: [{
        id: 'branch', label: 'Web', children: [
            { id: 'leaf', label: 'Vue' },
            { id: 'long', label: 'ProjectInternationalization' },
        ],
    }],
}]

it.each(['select', 'single', 'checkbox'] as const)('%s 在大字窄栏内保持缩进、短名称和选择标记可见', async mode => {
    const originalSize = document.documentElement.style.fontSize
    document.documentElement.style.fontSize = largeFontSize
    const wrapper = mount(defineComponent(() => () => h('div', { dir: 'rtl', style: { width: narrowWidth } }, [
        mode === 'select'
            ? h(TreeSelect, { nodes, modelValue: 'leaf', searchable: false })
            : h(TreeView, {
                nodes, selectionMode: mode, defaultExpanded: ['root', 'branch'],
                modelValue: 'leaf', checkedIds: ['leaf'],
            }),
    ])))
    try {
        if (mode === 'select') {
            await userEvent.click(wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!)
            for (const id of ['root', 'branch']) {
                const item = document.querySelector<HTMLElement>(`[data-tree-node-id="${id}"]`)!
                if (item.getAttribute('aria-expanded') === 'false') {
                    item.focus()
                    await userEvent.keyboard('{ArrowLeft}')
                }
            }
        }
        const tree = document.querySelector<HTMLElement>('[role="tree"]')!
        const row = (id: string) => tree.querySelector<HTMLElement>(`[data-tree-node-id="${id}"] > div`)!
        const start = (id: string) => parseFloat(getComputedStyle(row(id)).paddingInlineStart)
        expect(start('branch')).toBeGreaterThan(start('root'))
        expect(start('leaf')).toBeGreaterThan(start('branch'))
        const label = row('leaf').querySelector<HTMLElement>('[data-tree-label]')!
        const mark = row('leaf').querySelector(mode === 'checkbox' ? '[role="checkbox"]' : '[aria-hidden="true"] > svg')!
        expect(mark.getBoundingClientRect().width).toBeGreaterThan(0)
        const lineHeight = Math.ceil(parseFloat(getComputedStyle(label).lineHeight))
        expect(label.clientHeight).toBeLessThanOrEqual(lineHeight)
        for (const element of [tree, ...tree.querySelectorAll('[data-tree-label]')]) {
            expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth)
        }
        Object.assign(label.style, { fontFamily: 'monospace', letterSpacing: '0.12em' })
        expect(label.clientHeight).toBeLessThanOrEqual(lineHeight)
        expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
    } finally {
        wrapper.unmount()
        document.documentElement.style.fontSize = originalSize
    }
})

it.each(['single', 'checkbox'] as const)('%s 深层树项加载与重试时保留名称、标记和点击面积', async selectionMode => {
    const originalSize = document.documentElement.style.fontSize
    document.documentElement.style.fontSize = largeFontSize
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    let failLoad!: (reason: Error) => void
    const pending = new Promise<never>((_, reject) => { failLoad = reject })
    const load = vi.fn().mockReturnValueOnce(pending)
        .mockResolvedValueOnce([{ id: 'loaded', label: '明细', isLeaf: true }])
    const wrapper = mount(TreeView, { props: {
        nodes: [{ id: 'root', label: '库', loaded: true, children: [
            { id: 'branch', label: 'Web', loaded: true, children: [{ id: 'file', label: 'Vue' }] },
        ] }],
        selectionMode, modelValue: 'file', checkedIds: ['file'],
        defaultExpanded: ['root', 'branch', 'file'], lazy: true, retryOnError: true, load,
    } })
    try {
        const tree = wrapper.element as HTMLElement
        tree.style.width = narrowWidth
        const item = tree.querySelector<HTMLElement>('[data-tree-node-id="file"]')!
        const label = item.querySelector<HTMLElement>('[data-tree-label]')!
        const assertFits = () => {
            expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
            expect(label.clientHeight).toBeLessThanOrEqual(Math.ceil(parseFloat(getComputedStyle(label).lineHeight)))
            expect(tree.scrollWidth).toBeLessThanOrEqual(tree.clientWidth)
        }
        await expect.poll(() => item.getAttribute('aria-busy')).toBe('true')
        expect(item.querySelector('.animate-spin')!.getBoundingClientRect().width).toBeGreaterThan(0)
        assertFits()
        failLoad(new Error('加载失败'))
        const retry = () => item.querySelector<HTMLButtonElement>('button[title]')
        await expect.poll(retry).toBeTruthy()
        assertFits()
        const bounds = retry()!.getBoundingClientRect()
        const center = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
        expect(retry()!.contains(center)).toBe(true)
        item.focus()
        await userEvent.tab()
        expect(document.activeElement).toBe(retry())
        await userEvent.keyboard('{Enter}')
        await expect.poll(() => item.textContent).toContain('明细')
        expect(document.activeElement).toBe(item)
    } finally {
        wrapper.unmount()
        document.documentElement.style.fontSize = originalSize
        log.mockRestore()
    }
})
