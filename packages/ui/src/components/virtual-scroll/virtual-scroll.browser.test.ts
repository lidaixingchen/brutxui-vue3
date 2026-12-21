import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import VirtualScrollTestFixture from '@/test/fixtures/VirtualScrollTestFixture.vue'
import { mount } from '@/test/browser-mount'
import VirtualScroll from './VirtualScroll.vue'

const PAGE_LENGTH = 8
const PAGE_COUNT = 25
const ESTIMATED_HEIGHT = 72
const SHORT_HEIGHT = 56
const TALL_HEIGHT = 96

describe('VirtualScroll Browser Integration (Chromium)', () => {
    let host: HTMLDivElement | null = null

    beforeEach(() => {
        host = document.createElement('div')
        document.body.appendChild(host)
    })

    afterEach(() => {
        if (host && host.parentNode) {
            host.parentNode.removeChild(host)
            host = null
        }
    })

    it('挂载后立即定位时显示最后请求的项目', async () => {
        const items = Array.from({ length: PAGE_LENGTH * PAGE_COUNT }, (_, index) => index)
        const list = shallowRef<{ scrollToIndex: (index: number) => void }>()
        const wrapper = mount(defineComponent(() => () => h(VirtualScroll<number>, {
            ref: list, items, itemHeight: SHORT_HEIGHT,
            style: { position: 'relative', height: `${SHORT_HEIGHT * PAGE_LENGTH}px`, overflow: 'auto' },
        }, { default: ({ item }: { item: number }) => h('div', item) })), { attachTo: host! })

        try {
            const target = items.length / 2
            list.value!.scrollToIndex(items.length - 1)
            list.value!.scrollToIndex(target)
            const viewport = wrapper.element
            await expect.poll(() => {
                const row = viewport.querySelector(`[data-index="${target}"]`)?.getBoundingClientRect()
                const bounds = viewport.getBoundingClientRect()
                return row && row.top >= bounds.top && row.bottom <= bounds.bottom
            }).toBe(true)
        } finally {
            wrapper.unmount()
        }
    })

    it.each([0, SHORT_HEIGHT])('emits once per vertical entry into the scroll-end range (%i px)', async (threshold) => {
        const viewportSize = SHORT_HEIGHT * 2
        const items = Array.from({ length: PAGE_LENGTH }, (_, index) => index)
        const scrollEvents: number[] = []
        let scrollEndEvents = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<number>, {
                items,
                itemHeight: SHORT_HEIGHT,
                scrollEndThreshold: threshold,
                style: { position: 'relative', width: `${viewportSize}px`, height: `${viewportSize}px`, overflow: 'auto' },
                onScroll: offset => scrollEvents.push(offset),
                onScrollEnd: () => { scrollEndEvents += 1 },
            }, {
                default: ({ item }: { item: number }) => h('div', { style: { width: `${viewportSize * 2}px` } }, item),
            }),
        }), { attachTo: host! })

        try {
            const container = wrapper.element as HTMLElement
            await expect.poll(() => container.scrollHeight).toBe(items.length * SHORT_HEIGHT)
            await expect.poll(() => container.scrollWidth).toBe(viewportSize * 2)
            const bottom = container.scrollHeight - container.clientHeight

            async function scrollTo(top: number, left: number) {
                const previousEventCount = scrollEvents.length
                container.scrollTo({ top, left })
                await expect.poll(() => scrollEvents.length).toBeGreaterThan(previousEventCount)
                expect(scrollEvents.at(-1)).toBe(top)
            }

            const boundary = bottom - (threshold || 1)
            await scrollTo(boundary, 0)
            expect(scrollEndEvents).toBe(0)

            await scrollTo(bottom - Math.max(0, threshold - 1), 0)
            expect(scrollEndEvents).toBe(1)

            await scrollTo(bottom, SHORT_HEIGHT)
            await scrollTo(bottom, 0)
            expect(scrollEndEvents).toBe(1)

            await scrollTo(boundary, 0)
            expect(scrollEndEvents).toBe(1)

            await scrollTo(bottom, 0)
            expect(scrollEndEvents).toBe(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps horizontal overflow out of vertical scroll-end detection', async () => {
        const viewportSize = SHORT_HEIGHT * 2
        const scrollEvents: number[] = []
        let scrollEndEvents = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<number>, {
                items: [],
                itemHeight: SHORT_HEIGHT,
                style: { position: 'relative', width: `${viewportSize}px`, height: `${viewportSize}px`, overflow: 'auto' },
                onScroll: offset => scrollEvents.push(offset),
                onScrollEnd: () => { scrollEndEvents += 1 },
            }, {
                empty: () => h('div', { style: { width: `${viewportSize * 2}px` } }, 'Empty list'),
            }),
        }), { attachTo: host! })

        try {
            const container = wrapper.element as HTMLElement
            await expect.poll(() => container.scrollWidth).toBe(viewportSize * 2)
            expect(container.scrollHeight).toBe(container.clientHeight)
            container.scrollLeft = SHORT_HEIGHT
            await expect.poll(() => scrollEvents).toEqual([0])
            expect(scrollEndEvents).toBe(0)
        } finally {
            wrapper.unmount()
        }
    })

    it.each(['row', 'viewport', 'list'])('emits again after %s geometry moves the bottom range away from the viewport', async (geometry) => {
        const initialHeight = SHORT_HEIGHT * 3
        const sizeChange = SHORT_HEIGHT * 2
        const viewportHeight = ref(initialHeight)
        const lastRowHeight = ref(SHORT_HEIGHT)
        const items = ref(Array.from({ length: PAGE_LENGTH }, (_, index) => index))
        const lastItem = items.value.at(-1)
        let endCount = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<number>, {
                items: items.value,
                itemHeight: SHORT_HEIGHT,
                dynamicHeight: geometry === 'row',
                scrollEndThreshold: SHORT_HEIGHT,
                overscan: 0,
                style: { height: `${viewportHeight.value}px`, overflow: 'auto' },
                onScrollEnd: () => { endCount += 1 },
            }, {
                default: ({ item }: { item: number }) => h('div', {
                    style: { height: `${item === lastItem ? lastRowHeight.value : SHORT_HEIGHT}px` },
                }, item),
            }),
        }), { attachTo: host! })

        try {
            const viewport = wrapper.element as HTMLElement
            const remaining = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
            const scrollToEnd = () => { viewport.scrollTop = viewport.scrollHeight }
            await expect.poll(() => viewport.scrollHeight).toBe(PAGE_LENGTH * SHORT_HEIGHT)
            scrollToEnd()
            await expect.poll(() => endCount).toBe(1)
            await expect.poll(() => viewport.querySelector('[data-index]:last-child')?.textContent).toBe(String(lastItem))

            if (geometry === 'row') lastRowHeight.value += sizeChange
            if (geometry === 'viewport') viewportHeight.value -= sizeChange
            if (geometry === 'list') items.value.push(PAGE_LENGTH, PAGE_LENGTH + 1)
            await expect.poll(remaining).toBe(sizeChange)
            expect(endCount).toBe(1)

            scrollToEnd()
            await expect.poll(() => endCount).toBe(2)
            expect(remaining()).toBe(0)
        } finally {
            wrapper.unmount()
        }
    })

    it('rearms across layout changes that move the bottom range away and back without scrolling', async () => {
        const initialHeight = SHORT_HEIGHT * 3
        const viewportHeight = ref(initialHeight)
        const items = Array.from({ length: PAGE_LENGTH }, (_, index) => index)
        let endCount = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<number>, {
                items,
                itemHeight: SHORT_HEIGHT,
                scrollEndThreshold: SHORT_HEIGHT,
                style: { height: `${viewportHeight.value}px`, overflow: 'auto' },
                onScrollEnd: () => { endCount += 1 },
            }, {
                default: ({ item }: { item: number }) => item,
            }),
        }), { attachTo: host! })

        try {
            const viewport = wrapper.element as HTMLElement
            const remaining = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
            await expect.poll(() => viewport.scrollHeight).toBe(PAGE_LENGTH * SHORT_HEIGHT)
            viewport.scrollTop = viewport.scrollHeight
            await expect.poll(() => endCount).toBe(1)

            viewportHeight.value -= SHORT_HEIGHT * 2
            await nextTick()
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
            expect(remaining()).toBeGreaterThan(SHORT_HEIGHT)
            viewportHeight.value = initialHeight - SHORT_HEIGHT / 2
            await expect.poll(remaining).toBe(SHORT_HEIGHT / 2)
            expect(endCount).toBe(1)

            viewport.scrollTop = viewport.scrollHeight
            await expect.poll(() => endCount).toBe(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps a layout clamp out of scroll-end detection', async () => {
        const viewportHeight = ref(SHORT_HEIGHT * 2)
        const items = Array.from({ length: PAGE_LENGTH }, (_, index) => index)
        const scrollEvents: number[] = []
        let endCount = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<number>, {
                items,
                itemHeight: SHORT_HEIGHT,
                scrollEndThreshold: 0,
                style: { height: `${viewportHeight.value}px`, overflow: 'auto' },
                onScroll: offset => scrollEvents.push(offset),
                onScrollEnd: () => { endCount += 1 },
            }, {
                default: ({ item }: { item: number }) => item,
            }),
        }), { attachTo: host! })

        try {
            const viewport = wrapper.element as HTMLElement
            await expect.poll(() => viewport.scrollHeight).toBe(PAGE_LENGTH * SHORT_HEIGHT)
            const offset = viewport.scrollHeight - viewport.clientHeight - SHORT_HEIGHT
            viewport.scrollTop = offset
            await expect.poll(() => scrollEvents.at(-1)).toBe(offset)
            expect(endCount).toBe(0)

            viewportHeight.value += SHORT_HEIGHT * 2
            await expect.poll(() => scrollEvents.at(-1)).toBe(offset - SHORT_HEIGHT)
            expect(endCount).toBe(0)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps virtualizer offset corrections out of scroll-end detection', async () => {
        const viewportHeight = ref(SHORT_HEIGHT * 2)
        const rowHeight = ref(SHORT_HEIGHT)
        const adjustment = SHORT_HEIGHT / 4
        const items = Array.from({ length: PAGE_LENGTH }, (_, index) => index)
        const resizedItem = PAGE_LENGTH / 2
        const scrollEvents: number[] = []
        let endCount = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<number>, {
                items,
                itemHeight: SHORT_HEIGHT,
                dynamicHeight: true,
                scrollEndThreshold: SHORT_HEIGHT,
                style: { height: `${viewportHeight.value}px`, overflow: 'auto', overflowAnchor: 'none' },
                onScroll: offset => scrollEvents.push(offset),
                onScrollEnd: () => { endCount += 1 },
            }, {
                default: ({ item }: { item: number }) => h('div', {
                    style: { height: `${item === resizedItem ? rowHeight.value : SHORT_HEIGHT}px` },
                }, item),
            }),
        }), { attachTo: host! })

        try {
            const viewport = wrapper.element as HTMLElement
            const remaining = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
            await expect.poll(() => viewport.scrollHeight).toBe(PAGE_LENGTH * SHORT_HEIGHT)
            const offset = viewport.scrollHeight - viewport.clientHeight - SHORT_HEIGHT - 1
            viewport.scrollTop = offset
            await expect.poll(() => scrollEvents.at(-1)).toBe(offset)

            viewportHeight.value += adjustment
            await expect.poll(remaining).toBe(SHORT_HEIGHT + 1 - adjustment)
            expect(endCount).toBe(0)

            rowHeight.value += adjustment
            await expect.poll(() => scrollEvents.at(-1)).toBe(offset + adjustment)
            expect(endCount).toBe(0)

            viewport.scrollTop = viewport.scrollHeight
            await expect.poll(() => endCount).toBe(1)
        } finally {
            wrapper.unmount()
        }
    })

    it('renders bounded DOM nodes for 500 items and recycles invisible items on scroll', async () => {
        const wrapper = mount(VirtualScrollTestFixture, { attachTo: host! })

        // 等待动态导入 @tanstack/vue-virtual 与 virtualizer mount
        await nextTick()
        await new Promise(r => setTimeout(r, 200))

        const scrollContainer = host!.querySelector('[role="list"]') as HTMLElement
        expect(scrollContainer).not.toBeNull()

        // 1. 初始挂载时，500 个数据项中实际挂载的 DOM 节点数量必须远小于 500（不可见区回收）
        const initialNodes = scrollContainer.querySelectorAll('[data-index]')
        expect(initialNodes.length).toBeGreaterThan(0)
        expect(initialNodes.length).toBeLessThan(50)

        // 验证首项可见
        const firstItem = scrollContainer.querySelector('[data-index="0"]')
        expect(firstItem).not.toBeNull()

        // 2. 模拟真实滚动操作（向下滚动 2000px）
        scrollContainer.scrollTop = 2000
        scrollContainer.dispatchEvent(new Event('scroll'))
        await nextTick()
        await new Promise(r => setTimeout(r, 200))

        // 3. 验证滚动后 DOM 窗口推进与旧节点回收（保持有限节点数量，远小于 500）
        const scrolledNodes = scrollContainer.querySelectorAll('[data-index]')
        expect(scrolledNodes.length).toBeLessThan(50)

        // 顶部已离开可见区的项（索引 0）已被回收
        const recycledItem = scrollContainer.querySelector('[data-index="0"]')
        expect(recycledItem).toBeNull()

        // 当前滚动位置（2000px / 40px = index 50 附近）的项已被渲染
        const middleItem = scrollContainer.querySelector('[data-index="50"]')
        expect(middleItem).not.toBeNull()

        wrapper.unmount()
    })

    it('keeps measurements only for current keyed items across page replacements', async () => {
        const buildPage = (page: number) => Array.from({ length: PAGE_LENGTH }, (_, index) => ({
            id: page * PAGE_LENGTH + index,
            height: index % 2 ? SHORT_HEIGHT : TALL_HEIGHT,
        }))
        type Item = ReturnType<typeof buildPage>[number]
        interface ListState {
            measure: () => void
            virtualizer: { itemSizeCache: Map<number, number> } & (
                { elementsCache: Map<number, Element> } | { measureElementCache: Map<number, Element> }
            )
        }
        const items = ref(buildPage(0))
        const list = shallowRef<ListState>()
        const wrapper = mount(defineComponent({
            setup: () => () => h(VirtualScroll<Item>, {
                ref: (value: unknown) => { list.value = value as ListState },
                items: items.value,
                itemKey: (item: Item) => item.id,
                itemHeight: ESTIMATED_HEIGHT,
                dynamicHeight: true,
                style: { height: `${PAGE_LENGTH * TALL_HEIGHT}px`, overflow: 'auto' },
            }, {
                default: ({ item }: { item: Item }) => h('div', { style: { height: `${item.height}px` } }, item.id),
            }),
        }), { attachTo: host! })
        const cachedKeys = () => [...(list.value?.virtualizer?.itemSizeCache.keys() ?? [])].sort((a, b) => a - b)

        try {
            await expect.poll(cachedKeys).toEqual(items.value.map(item => item.id))
            for (let page = 1; page <= PAGE_COUNT; page++) {
                items.value = buildPage(page)
                await nextTick()
            }

            const currentKeys = items.value.map(item => item.id)
            await expect.poll(cachedKeys).toEqual(currentKeys)
            const virtualizer = list.value!.virtualizer
            const elements = 'elementsCache' in virtualizer ? virtualizer.elementsCache : virtualizer.measureElementCache
            expect(new Set(elements.keys())).toEqual(new Set(currentKeys))
            expect(Array.from(host!.querySelectorAll('[data-index]'), el => el.textContent)).toEqual(currentKeys.map(String))

            const firstItem = host!.querySelector<HTMLElement>('[data-index="0"] > div')!
            firstItem.style.height = `${SHORT_HEIGHT}px`
            list.value!.measure()
            expect(virtualizer.itemSizeCache.get(currentKeys[0])).toBe(SHORT_HEIGHT)
        } finally {
            wrapper.unmount()
        }
    })
})
