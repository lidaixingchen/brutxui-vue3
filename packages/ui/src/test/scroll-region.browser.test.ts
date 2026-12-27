import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import Button from '@/components/button/Button.vue'
import Table from '@/components/table/Table.vue'
import TableBody from '@/components/table/TableBody.vue'
import TableRow from '@/components/table/TableRow.vue'
import TableCell from '@/components/table/TableCell.vue'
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

    it('横向表格只在内容超宽时加入 Tab 顺序，并保留原生表格名称', async () => {
        const width = ref(COMPACT_WIDTH)
        const columns = ref(['发票'])
        const name = '付款记录'
        mounted = mount(defineComponent({
            setup: () => () => h('div', { style: { width: width.value } }, [
                h('button', '开始'),
                h(Table, { ariaLabel: name }, () => h(TableBody, () => h(TableRow, () =>
                    columns.value.map(text => h(TableCell, { key: text, class: 'whitespace-nowrap' }, () => text))))),
            ]),
        }))
        const table = mounted.element.querySelector('table')!
        const viewport = table.parentElement!
        expect(viewport.hasAttribute('tabindex')).toBe(false)
        expect(table.getAttribute('aria-label')).toBe(name)
        columns.value.push('INV-2026-0319', '等待支付', '待收金额')
        await enterRegion(viewport)
        expect(viewport.getAttribute('role')).toBe('group')
        expect(viewport.getAttribute('aria-label')).toBe(name)
        await userEvent.keyboard('{ArrowRight}')
        await expect.poll(() => viewport.scrollLeft).toBeGreaterThan(0)
        width.value = FULL_WIDTH
        await expect.element(viewport).not.toHaveAttribute('tabindex')
        expect(viewport.hasAttribute('role')).toBe(false)
        expect(viewport.hasAttribute('aria-label')).toBe(false)
        width.value = COMPACT_WIDTH
        await expect.element(viewport).toHaveAttribute('tabindex', '0')
        columns.value = ['金额']
        await expect.element(viewport).not.toHaveAttribute('tabindex')
    })

    it('斑马纹与悬停效果保留奇偶行的选中配色', async () => {
        const selected = { 'data-state': 'selected' }
        mounted = mount(defineComponent({
            setup: () => () => h(Table, () => h(TableBody, () =>
                [selected, selected, {}, {}].map(attrs =>
                    h(TableRow, attrs, () => h(TableCell, () => '发票'))))),
        }))
        const [odd, even, , stripe] = mounted.element.querySelectorAll('tr')
        const colors = (row: Element) => {
            const style = getComputedStyle(row)
            return [style.backgroundColor, style.color]
        }
        expect(colors(even!)).toEqual(colors(odd!))
        expect(colors(even!)).not.toEqual(colors(stripe!))
        await userEvent.hover(even!)
        await expect.poll(() => colors(even!)).toEqual(colors(odd!))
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

    it('虚拟列表按溢出和调用方设置提供键盘入口', async () => {
        const items = ref(rows)
        const tabIndex = ref<number>()
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', '开始'),
                h(VirtualScroll<number>, {
                    items: items.value,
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
        tabIndex.value = -1
        await expect.element(list).toHaveAttribute('tabindex', '-1')
    })

    it('虚拟表体随栏宽切换行操作与滚动入口', async () => {
        const width = ref(FULL_WIDTH)
        mounted = mount(defineComponent(() => () => h('div', { style: { width: width.value } }, [
            h('style', `@container (width <= ${COMPACT_WIDTH}) { .virtual-row-action { display: none } }`),
            h(Button, {}, () => '开始'),
            h(VirtualScroll<number>, { items: rows, role: 'rowgroup', size: 'sm', style: { containerType: 'inline-size' } }, {
                default: () => h(Button, { class: 'virtual-row-action' }, () => '查看'),
            }),
        ])))
        const list = mounted.element.querySelector<HTMLElement>('.virtual-scroll-root')!
        await expect.poll(() => list.querySelector('button')?.offsetWidth).toBeGreaterThan(0)
        await expect.element(list).toHaveAttribute('tabindex', '-1')
        width.value = COMPACT_WIDTH
        await expect.poll(() => list.querySelector('button')?.offsetWidth).toBe(0)
        await enterRegion(list)
        width.value = FULL_WIDTH
        await expect.element(list).toHaveAttribute('tabindex', '-1')
    })

    it('虚拟表体在可见行控件与滚动区域之间切换键盘入口', async () => {
        const actions = ref(false)
        const visible = ref(true)
        const disabled = ref(false)
        const role = ref('list')
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h(Button, {}, () => '开始'),
                h(VirtualScroll<number>, { items: rows, role: role.value, size: 'sm' }, {
                    default: ({ item }: { item: number }) => actions.value
                        ? h(Button, {
                            style: { display: visible.value ? undefined : 'none' },
                            disabled: disabled.value,
                        }, () => String(item))
                        : String(item),
                }),
            ]),
        }))
        const list = mounted.element.querySelector<HTMLElement>('.virtual-scroll-root')!
        await enterRegion(list)
        role.value = 'rowgroup'
        await expect.element(list).toHaveAttribute('role', 'rowgroup')
        await enterRegion(list)
        actions.value = true
        await expect.element(list).toHaveAttribute('tabindex', '-1')
        mounted.element.querySelector('button')!.focus()
        await userEvent.keyboard('{Tab}')
        expect(document.activeElement).toBe(list.querySelector('button'))
        disabled.value = true
        await enterRegion(list)
        disabled.value = false
        await expect.element(list).toHaveAttribute('tabindex', '-1')
        visible.value = false
        await enterRegion(list)
        visible.value = true
        await expect.element(list).toHaveAttribute('tabindex', '-1')
        actions.value = false
        await enterRegion(list)
        actions.value = true
        await expect.element(list).toHaveAttribute('tabindex', '-1')
        role.value = 'list'
        await enterRegion(list)
    })
})
