import { expect, it, vi } from 'vitest'
import { defineComponent, h, shallowRef } from 'vue'
import { mount } from '@/test/browser-mount'
import VirtualScroll from './VirtualScroll.vue'

const ROW_COUNT = 3000
const VIEWPORT_HEIGHT = 384
const ESTIMATED_HEIGHT = 40
const ACTUAL_HEIGHT = 84

it('动态行实测增高后仍能完整看到跳转目标并能继续向上滚动', async () => {
    // 触控版 iPadOS 报告桌面平台，虚拟器等滚动停止后才应用行高补偿。
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(1)
    let endCount = 0
    const items = Array.from({ length: ROW_COUNT }, (_, index) => index)
    const list = shallowRef<{
        scrollToIndex: (index: number) => void
        virtualizer: { isScrolling: boolean, scrollOffset: number }
    }>()
    const wrapper = mount(defineComponent(() => () => h(VirtualScroll<number>, {
        ref: list, items, dynamicHeight: true, itemHeight: ESTIMATED_HEIGHT,
        onScrollEnd: () => { endCount += 1 },
        style: { position: 'relative', height: `${VIEWPORT_HEIGHT}px`, overflow: 'auto' },
    }, { default: ({ item }: { item: number }) => h('div', { style: { height: `${ACTUAL_HEIGHT}px` } }, item) })))

    try {
        const viewport = wrapper.element
        const first = '[data-index="0"]'
        await expect.poll(() => viewport.querySelector(first)?.getBoundingClientRect().height).toBe(ACTUAL_HEIGHT)
        for (const target of [items.length / 2, items.length - 1]) {
            list.value!.scrollToIndex(target)
            await expect.poll(() => {
                const { isScrolling, scrollOffset } = list.value!.virtualizer
                if (isScrolling || viewport.scrollTop !== scrollOffset) return false
                const row = viewport.querySelector(`[data-index="${target}"]`)?.getBoundingClientRect()
                const bounds = viewport.getBoundingClientRect()
                return row && row.top >= bounds.top && row.bottom <= bounds.bottom
            }).toBe(true)
        }

        expect(endCount).toBe(1)
        const middle = items.length / 2
        list.value!.scrollToIndex(middle)
        await expect.poll(() => viewport.querySelector(`[data-index="${middle}"]`)).toBeTruthy()
        viewport.scrollTop = 0
        await expect.poll(() => {
            const { isScrolling, scrollOffset } = list.value!.virtualizer
            return !isScrolling && scrollOffset === 0 && viewport.querySelector(first) !== null
        }).toBe(true)
        expect(viewport.scrollTop).toBe(0)
    } finally {
        vi.restoreAllMocks()
        wrapper.unmount()
    }
})
