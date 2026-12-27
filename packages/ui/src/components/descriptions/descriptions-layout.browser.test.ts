import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Descriptions from './Descriptions.vue'
import DescriptionsItem from './DescriptionsItem.vue'

let wrapper: ReturnType<typeof mount> | undefined
let host: HTMLDivElement | undefined

afterEach(() => {
    wrapper?.unmount()
    host?.remove()
    wrapper = undefined
    host = undefined
})

describe('Descriptions 印章布局', () => {
    it.each([234, 650])('在 %ipx 宽度为印章保留正文前的空间', async (width: number) => {
        host = document.createElement('div')
        host.style.width = `${width}px`
        document.body.appendChild(host)
        wrapper = mount(defineComponent({ setup: () => () => h(Descriptions, { border: true, column: 1 }, {
                stamp: () => h('span', {
                    'data-test-stamp': '',
                    class: 'inline-block rotate-6 border-3 border-brutal px-2 py-0.5 text-xs font-black',
                }, '[ CONFIDENTIAL ]'),
                default: () => [
                    h(DescriptionsItem, { label: '编号' }, () => 'BX-2077-001'),
                    h(DescriptionsItem, { label: '密级' }, () => 'Top Secret'),
                ],
            }) }), { attachTo: host })
        await nextTick()
        const stamp = host.querySelector<HTMLElement>('[data-test-stamp]')!
        const grid = host.querySelector('dl')!
        const row = grid.firstElementChild!
        expect(stamp.getBoundingClientRect().bottom).toBeLessThanOrEqual(row.getBoundingClientRect().top)
        expect(grid.getBoundingClientRect().right).toBeLessThanOrEqual(host.getBoundingClientRect().right)
        expect(row.textContent).toContain('BX-2077-001')
    })
})

describe('Descriptions 长值布局', () => {
    it('在窄屏表格内完整显示无断点的制品标识', async () => {
        const width = 234
        const artifact = 'WORKSPACE_ADMINISTRATIVE_PERMISSION_EXPORT_CONFIGURATION'
        host = document.createElement('div')
        host.style.width = `${width}px`
        document.body.appendChild(host)
        wrapper = mount(defineComponent({
            setup: () => () => h(Descriptions, { border: true, column: 1 }, () =>
                h(DescriptionsItem, { label: '制品标识' }, () => artifact),
            ),
        }), { attachTo: host })
        await nextTick()

        const cell = Array.from(host.querySelectorAll('dd'))
            .find(element => element.textContent === artifact)!
        const range = document.createRange()
        range.selectNodeContents(cell)
        expect(range.getClientRects().length).toBeGreaterThan(1)
        expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth)
    })
})

const narrow = '12rem'
const double = '38rem'
const triple = '60rem'
const extraLong = 'POSTER_WORKSHOP_ACCESS_GROUP_2026_PRODUCTION'
const requestedSpan = 8

describe.each([true, false])('描述列表在不同栏宽内换行，border=%s', border => {
    it('从三列减至两列和单列，跨列项和长标题始终留在可见区域', () => {
        wrapper = mount(defineComponent(() => () => h('section', { style: { width: triple } }, [
            h(Descriptions, { border, title: extraLong }, () => [
                h(DescriptionsItem, { label: '制品标识', labelWidth: '30rem' }, () => extraLong),
                h(DescriptionsItem, { label: '纸张' }, () => '100g'),
                h(DescriptionsItem, { label: '状态' }, () => '已签收'),
                h(DescriptionsItem, { label: '地址', span: requestedSpan }, () => '北区'),
            ]),
        ])))
        const panel = wrapper.element as HTMLElement
        const list = panel.querySelector('dl')!
        const entries = Array.from(list.children) as HTMLElement[]
        const first = entries[0]!
        const term = first.querySelector('dt')!
        const value = first.querySelector('dd')!
        const last = entries.at(-1)!
        for (const [width, columns] of [[triple, 3], [double, 2], [narrow, 1]] as const) {
            panel.style.width = width
            expect(panel.scrollWidth).toBe(panel.clientWidth)
            expect(entries.filter(row => row.offsetTop === first.offsetTop)).toHaveLength(columns)
            expect(last.clientWidth).toBe(list.clientWidth)
            expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth)
            expect(value.clientWidth).toBeGreaterThanOrEqual(Math.floor(first.clientWidth / 2))
        }
        expect(term.getBoundingClientRect().bottom).toBeLessThanOrEqual(value.getBoundingClientRect().top)
        expect(value.clientWidth).toBe(first.clientWidth)
        expect(value.textContent).toBe(extraLong)
    })

    it('同一列表内普通项和整行项的默认标签边线对齐', () => {
        wrapper = mount(defineComponent(() => () => h('section', { style: { width: double } }, [
            h(Descriptions, { border, column: 2 }, () => [
                h(DescriptionsItem, { label: '数量' }, () => '2'),
                h(DescriptionsItem, { label: '状态' }, () => '已签收'),
                h(DescriptionsItem, { label: '地址', span: 2 }, () => '北区'),
            ]),
        ])))
        const terms = wrapper.element.querySelectorAll('dt')
        expect(terms[0]!.offsetWidth).toBe(terms[2]!.offsetWidth)
    })

    it('跨列按完整列和间隙分配剩余空间，末行延伸至内容边缘', () => {
        wrapper = mount(defineComponent(() => () => h('section', { style: { width: triple } }, [
            h(Descriptions, { border, column: 3, direction: 'vertical' }, () => [
                h(DescriptionsItem, { label: '数量' }, () => '2'),
                h(DescriptionsItem, { label: '收货地址', span: 2 }, () => '北区'),
                h(DescriptionsItem, { label: '备注' }, () => '自取'),
            ]),
        ])))
        const root = wrapper.element
        const list = root.querySelector('dl')!
        const [one, two, last] = Array.from(list.children, row => row.getBoundingClientRect())
        const gap = Number.parseFloat(getComputedStyle(list).columnGap)
        expect(one!.top).toBe(two!.top)
        expect(Math.abs(two!.width - (one!.width * 2 + gap))).toBeLessThan(1)
        expect(last!.width).toBe(list.clientWidth)
        expect(last!.top).toBeGreaterThan(one!.top)
    })
})
