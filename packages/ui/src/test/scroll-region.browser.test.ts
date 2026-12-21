import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import Timeline from '@/components/timeline/Timeline.vue'
import TimelineItem from '@/components/timeline/TimelineItem.vue'
import VirtualScroll from '@/components/virtual-scroll/VirtualScroll.vue'
import ScrollArea from '@/components/scroll-area/ScrollArea.vue'
import { mount } from './browser-mount'
import '../../dist/styles.css'

const COMPACT_WIDTH = '16rem'
const FULL_WIDTH = '40rem'
const LIST_LENGTH = 40
const rows = Array.from({ length: LIST_LENGTH }, (_, index) => index)
let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

async function enterRegion(region: HTMLElement) {
    await expect.element(region).toHaveAttribute('tabindex', '0')
    const before = mounted!.element.querySelector('button')!
    before.focus()
    await userEvent.keyboard('{Tab}')
    await expect.element(region).toHaveFocus()
    expect(getComputedStyle(region).boxShadow).not.toBe('none')
}

describe('滚动区域键盘访问', () => {
    it.each(['virtual', 'scroll-area'])('Tab 进入页面底部的 %s 区域后保留内部进度并露出整个区域', async kind => {
        const content = () => kind === 'virtual'
            ? h(VirtualScroll<number>, { items: rows, size: 'sm' }, { default: ({ item }: { item: number }) => String(item) })
            : h(ScrollArea, { class: 'h-64' }, () => rows.map(item => h('p', String(item))))
        mounted = mount(defineComponent({
            setup: () => () => h('div', { style: { paddingBottom: '100vh' } }, [
                h('button', '开始'),
                h('div', { style: { marginTop: 'calc(100vh - 4rem)' } }, [content()]),
            ]),
        }))
        const viewport = mounted.element.querySelector<HTMLElement>('.virtual-scroll-root, [data-reka-scroll-area-viewport]')!
        await expect.element(viewport).toHaveAttribute('tabindex', '0')
        const offset = viewport.clientHeight
        viewport.scrollTop = offset
        const start = viewport.scrollTop
        expect(start).toBeGreaterThan(0)
        mounted.element.querySelector('button')!.focus()
        window.scrollTo(0, 0)
        expect(viewport.getBoundingClientRect().bottom).toBeGreaterThan(window.innerHeight)
        await userEvent.tab()
        await expect.element(viewport).toHaveFocus()
        await expect.poll(() => viewport.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight)
        expect(viewport.scrollTop).toBe(start)
        if (kind === 'scroll-area') {
            expect(parseFloat(getComputedStyle(viewport).outlineOffset)).toBeLessThan(0)
        }
    })

    it('横向时间线随条目和宽度变化提供方向键滚动入口', async () => {
        const width = ref(COMPACT_WIDTH)
        const steps = ref(['创建'])
        const orientation = ref<'horizontal' | 'vertical'>('horizontal')
        mounted = mount(defineComponent({
            setup: () => () => h('div', { style: { width: width.value } }, [
                h('button', '开始'),
                h(Timeline, { orientation: orientation.value }, () =>
                    steps.value.map(step => h(TimelineItem, { key: step }, () => step))),
            ]),
        }))
        const timeline = mounted.element.querySelector<HTMLElement>('[role="list"]')!
        expect(timeline.hasAttribute('tabindex')).toBe(false)
        steps.value.push('完成')
        await enterRegion(timeline)
        await userEvent.keyboard('{ArrowRight}')
        await expect.poll(() => timeline.scrollLeft).toBeGreaterThan(0)
        width.value = FULL_WIDTH
        await expect.element(timeline).not.toHaveAttribute('tabindex')
        width.value = COMPACT_WIDTH
        await expect.element(timeline).toHaveAttribute('tabindex', '0')
        orientation.value = 'vertical'
        await expect.element(timeline).not.toHaveAttribute('tabindex')
    })

    it('虚拟列表可翻页，内容收短或用作表格行组时沿用外层导航', async () => {
        const items = ref(rows)
        const role = ref('list')
        const tabIndex = ref<number>()
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', '开始'),
                h(VirtualScroll<number>, {
                    items: items.value,
                    role: role.value,
                    size: 'sm',
                    ...(tabIndex.value === undefined ? {} : { tabindex: tabIndex.value }),
                }, { default: ({ item }: { item: number }) => String(item) }),
            ]),
        }))
        const list = mounted.element.querySelector<HTMLElement>('.virtual-scroll-root')!
        await enterRegion(list)
        await userEvent.keyboard('{PageDown}')
        await expect.poll(() => list.scrollTop).toBeGreaterThan(0)
        items.value = rows.slice(0, 1)
        await expect.element(list).not.toHaveAttribute('tabindex')
        items.value = rows
        await expect.element(list).toHaveAttribute('tabindex', '0')
        role.value = 'rowgroup'
        await expect.element(list).not.toHaveAttribute('tabindex')
        role.value = 'list'
        tabIndex.value = -1
        await expect.element(list).toHaveAttribute('tabindex', '-1')
    })
})
