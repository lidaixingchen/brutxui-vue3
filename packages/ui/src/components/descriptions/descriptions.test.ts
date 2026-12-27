import { mount } from '@vue/test-utils'
import { Comment, Fragment, h, ref } from 'vue'
import { vi } from 'vitest'
import Descriptions from './Descriptions.vue'
import DescriptionsItem from './DescriptionsItem.vue'

const item = () => h(DescriptionsItem, { label: '订单号' }, () => 'BX-2077-001')

describe('Descriptions 标题与印章', () => {
    it('默认标题和替代标题各自只显示一次', async () => {
        const title = ref<string>()
        const render = vi.fn(() => title.value
            ? h('h2', title.value)
            : h(Fragment, [h(Comment), '  ']))
        const wrapper = mount(Descriptions, { props: { title: '订单' }, slots: { title: render, default: item } })
        expect(render).toHaveBeenCalledTimes(1)
        expect(wrapper.get('h3').text()).toBe('订单')
        title.value = '印刷订单'
        await wrapper.vm.$nextTick()
        expect(render).toHaveBeenCalledTimes(2)
        expect(wrapper.find('h3').exists()).toBe(false)
        expect(wrapper.get('h2').text()).toBe('印刷订单')
    })

    it('动态插槽按内容添加和移除标题区域', async () => {
        const show = ref(false)
        const wrapper = mount({
            render: () => h(Descriptions, { title: ' ' }, {
                ...(show.value ? { title: () => h('strong', '校样') } : {}),
                default: item,
            }),
        })
        const list = wrapper.get('dl').element
        expect(wrapper.text()).toBe('订单号BX-2077-001')
        expect(list.parentElement!.previousElementSibling).toBeNull()
        show.value = true
        await wrapper.vm.$nextTick()
        expect(wrapper.get('strong').text()).toBe('校样')
        show.value = false
        await wrapper.vm.$nextTick()
        expect(list.parentElement!.previousElementSibling).toBeNull()
        expect(wrapper.find('strong').exists()).toBe(false)
    })

    it('边框模式才渲染印章，印章在描述列表之前', async () => {
        const stamp = vi.fn(() => h('span', { class: 'stamp' }, '已核对'))
        const wrapper = mount(Descriptions, { slots: { stamp, default: item } })
        expect(stamp).not.toHaveBeenCalled()
        await wrapper.setProps({ border: true })
        expect(stamp).toHaveBeenCalledTimes(1)
        expect(wrapper.get('.stamp').element.compareDocumentPosition(wrapper.get('dl').element)
            & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('空插槽不占用印章和标题的位置', () => {
        const empty = () => h(Fragment, [h(Comment), ' '])
        const wrapper = mount(Descriptions, { props: { border: true }, slots: { stamp: empty, title: empty, default: item } })
        const list = wrapper.get('dl').element
        expect(list.previousElementSibling).toBeNull()
        expect(list.parentElement!.previousElementSibling).toBeNull()
    })
})

describe('Descriptions 标签和值', () => {
    it.each([true, false])('边框为 %s 时每个描述项只生成一组术语和定义', border => {
        const wrapper = mount(Descriptions, {
            props: { border, title: '印刷订单', class: 'order' },
            slots: {
                default: () => [
                    item(),
                    h(DescriptionsItem, { label: '地址', class: 'destination', span: 2 }, {
                        label: () => h('strong', '收货地址'),
                        default: () => '南门',
                    }),
                ],
            },
        })
        expect(wrapper.classes()).toContain('order')
        expect(wrapper.get('h3').text()).toBe('印刷订单')
        expect(wrapper.findAll('dl > div')).toHaveLength(2)
        expect(wrapper.findAll('dt').map(term => term.text())).toEqual(['订单号', '收货地址'])
        expect(wrapper.findAll('dd').map(value => value.text())).toEqual(['BX-2077-001', '南门'])
        expect(wrapper.findAll('.destination')).toHaveLength(1)
        expect(wrapper.get('.destination dt strong').text()).toBe('收货地址')
        expect(wrapper.get('dt').classes().includes('bg-pattern-dots')).toBe(border)
    })

    it.each(['horizontal', 'vertical'] as const)('跨列与标签宽度随 %s 排列和边框状态更新', async direction => {
        const wrapper = mount(Descriptions, {
            props: { border: true, direction },
            slots: { default: () => h(DescriptionsItem, { label: '地址', span: 2, labelWidth: 120 }, () => '南门') },
        })
        const row = wrapper.get<HTMLDivElement>('dl > div')
        expect(row.element.style.flexGrow).toBe('2')
        expect(wrapper.get('dt').element.style.width).toBe(direction === 'horizontal' ? '120px' : '')
        await wrapper.setProps({ border: false, direction: 'vertical' })
        expect(wrapper.get('dt').element.style.width).toBe('')
        expect(wrapper.get('dt').classes()).not.toContain('bg-pattern-dots')
        expect(wrapper.get<HTMLDivElement>('dl > div').classes()).toContain('flex-col')
        await wrapper.setProps({ direction: 'horizontal' })
        expect(wrapper.get('dt').element.style.width).toBe('120px')
    })

    it.each([['', ''], ['5rem', '5rem'], [0, '0px'], [120, '120px']] as const)('标签宽度 %s 的样式为 %s', (labelWidth, expected) => {
        const wrapper = mount(Descriptions, { slots: { default: () => h(DescriptionsItem, { label: '编号', labelWidth }) } })
        expect(wrapper.get('dt').element.style.width).toBe(expected)
    })

    it.each([[0, 1], [-1, 1], [Number.NaN, 1], [Infinity, 1], [1.5, 1], [2.9, 2]] as const)(
        '列数与跨列数 %s 均归一化为 %s',
        (value, expected) => {
            const wrapper = mount(Descriptions, {
                props: { column: value },
                slots: { default: () => h(DescriptionsItem, { label: '备注', span: value }) },
            })
            expect(wrapper.get('dl').element.style.getPropertyValue('--descriptions-columns')).toBe(String(expected))
            expect(wrapper.get<HTMLDivElement>('dl > div').element.style.flexGrow).toBe(String(expected))
        },
    )
})
