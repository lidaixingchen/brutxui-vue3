import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from './browser-mount'
import BrutalistHero from '@/components/brutalist-hero/BrutalistHero.vue'
import ColorPicker from '@/components/color-picker/ColorPicker.vue'
import type { FooterLinkGroup } from '@/components/footer-section/types'
import FooterSection from '@/components/footer-section/FooterSection.vue'
import NumberInput from '@/components/number-input/NumberInput.vue'
import PricingSection from '@/components/pricing-section/PricingSection.vue'
import Transfer from '@/components/transfer/Transfer.vue'
import '../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | undefined
const plans = [{ name: '标准版', price: '￥25', description: '个人使用', features: ['全部主题'] }]
const linkGroups: FooterLinkGroup[] = [{ title: '产品', links: [{ label: '组件库', href: '#' }] }]
const layouts = [
    { display: 'inline-block' },
    { width: 'fit-content' },
    { display: 'inline-block', maxWidth: '100%' },
]
const narrowColumn = '14rem'

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('由内容决定宽度的父级', () => {
    it.each([
        ['数字输入框', () => h(NumberInput, { modelValue: 12 })],
        ['颜色选择器', () => h(ColorPicker)],
        ['穿梭框', () => h(Transfer, { data: [] })],
        ['定价区', () => h(PricingSection, { plans })],
        ['首屏', () => h(BrutalistHero)],
        ['页脚', () => h(FooterSection, { logoText: 'BrutxUI', linkGroups })],
    ] as const)('%s 能撑开父级并随可用宽度收窄', (_, render) => {
        wrapper = mount({
            render: () => h('section', layouts.map(layout =>
                h('div', { style: layout }, [render()]))),
        })
        const root = wrapper.element as HTMLElement
        for (const box of root.children) {
            const control = box.firstElementChild!
            expect(box.clientWidth).toBeGreaterThan(0)
            expect(box.clientWidth).toBeLessThanOrEqual(root.clientWidth)
            expect(control.getBoundingClientRect().width).toBe(box.clientWidth)
        }
        root.style.width = narrowColumn
        for (const box of root.children) {
            expect(box.clientWidth).toBeLessThanOrEqual(root.clientWidth)
            expect(box.firstElementChild!.getBoundingClientRect().width).toBe(box.clientWidth)
        }
    })
})
