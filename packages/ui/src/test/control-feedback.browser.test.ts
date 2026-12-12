import { afterEach, describe, expect, it, vi } from 'vitest'
import { cdp, commands, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { mount } from './browser-mount'
import Accordion from '@/components/accordion/Accordion.vue'
import AccordionItem from '@/components/accordion/AccordionItem.vue'
import AccordionTrigger from '@/components/accordion/AccordionTrigger.vue'
import HardcoreInput from '@/components/hardcore-input/HardcoreInput.vue'
import ImageCard from '@/components/image-card/ImageCard.vue'
import Menu from '@/components/menu/Menu.vue'
import MenuItem from '@/components/menu/MenuItem.vue'
import Progress from '@/components/progress/Progress.vue'
import Textarea from '@/components/textarea/Textarea.vue'
import TimelineDot from '@/components/timeline/TimelineDot.vue'
import TreeView from '@/components/tree-view/TreeView.vue'
import Button from '@/components/button/Button.vue'
import CardWindowHeader from '@/components/card-window-header/CardWindowHeader.vue'
import Checkbox from '@/components/checkbox/Checkbox.vue'
import Pagination from '@/components/pagination/Pagination.vue'
import RadioGroup from '@/components/radio-group/RadioGroup.vue'
import RadioGroupItem from '@/components/radio-group/RadioGroupItem.vue'
import Skeleton from '@/components/skeleton/Skeleton.vue'
import Slider from '@/components/slider/Slider.vue'
import BreadcrumbLink from '@/components/breadcrumb/BreadcrumbLink.vue'
import Card3D from '@/components/card-3d/Card3D.vue'
import CopyToClipboard from '@/components/copy-to-clipboard/CopyToClipboard.vue'
import FooterSection from '@/components/footer-section/FooterSection.vue'
import Input from '@/components/input/Input.vue'
import NumberInput from '@/components/number-input/NumberInput.vue'
import Rate from '@/components/rate/Rate.vue'
import TagsInput from '@/components/tags-input/TagsInput.vue'
import TagsInputItem from '@/components/tags-input/TagsInputItem.vue'
import TagsInputItemDelete from '@/components/tags-input/TagsInputItemDelete.vue'
import Toggle from '@/components/toggle/Toggle.vue'
import '../../dist/styles.css'

const MINIMUM_TARGET_PX = 24
const SLIDER_MIDPOINT = 50
let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('紧凑控件的指针反馈', () => {
    it.each([
        ['幽灵按钮', () => h(Button, { variant: 'ghost' }, () => '更多'), 'button'],
        ['链接按钮', () => h(Button, { variant: 'link' }, () => '详情'), 'button'],
        ['复选框', () => h(Checkbox, { ariaLabel: '通知' }), '[role="checkbox"]'],
        ['单选框', () => h(RadioGroup, {}, () => h(RadioGroupItem, { value: '月付' })), '[role="radio"]'],
        ['滑块', () => h(Slider, { modelValue: [SLIDER_MIDPOINT] }), '[role="slider"]'],
        ['当前页', () => h(Pagination, { modelValue: 1, totalPages: 3, layout: 'pager' }), '[aria-current="page"]'],
    ] as const)('%s 在悬停和按压时保持命中区域稳定', async (_, render, selector) => {
        wrapper = mount({ render: () => h('div', { class: 'p-6' }, [render()]) })
        const control = wrapper.element.querySelector<HTMLElement>(selector)!
        await expect.element(control).toBeVisible()
        const position = () => control.getBoundingClientRect().toJSON()
        const before = position()
        await userEvent.hover(control)
        await Promise.all(control.getAnimations().map(animation => animation.finished))
        expect(position()).toEqual(before)
        await commands.pressPrimaryPointer()
        try {
            expect(control.matches(':active')).toBe(true)
            await Promise.all(control.getAnimations().map(animation => animation.finished))
            expect(position()).toEqual(before)
        } finally {
            await commands.releasePrimaryPointer()
        }
    })

    it('窗口指示灯的透明边缘可点按，且只触发对应操作', async () => {
        const actions = [vi.fn(), vi.fn(), vi.fn()]
        wrapper = mount(CardWindowHeader, { props: {
            title: '窗口', interactiveLamps: true,
            onClose: actions[0], onMinimize: actions[1], onMaximize: actions[2],
        } })
        const buttons = wrapper.element.querySelectorAll('button')
        expect(buttons).toHaveLength(actions.length)
        for (const [index, button] of buttons.entries()) {
            const rect = button.getBoundingClientRect()
            expect(rect.width).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX)
            expect(rect.height).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX)
            expect(button.firstElementChild!.getBoundingClientRect().width).toBeLessThan(rect.width)
            await userEvent.click(button, { position: { x: 1, y: 1 } })
            expect(actions[index]).toHaveBeenCalledOnce()
        }
        for (const action of actions) expect(action).toHaveBeenCalledOnce()
    })
})

it('减少动态效果时实体控件即时响应，骨架屏保持静止', async () => {
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    wrapper = mount({ render: () => h('div', [
        h(Button, {}, () => '继续'),
        h(Skeleton),
        h(BreadcrumbLink, { href: '#' }, () => '首页'),
        h(Card3D, { clickable: true }, () => '卡片'),
        h(CopyToClipboard, { text: '内容' }),
        h(FooterSection, { linkGroups: [{ title: '产品', links: [{ label: '组件库', href: '#' }] }] }),
        h(Input, { type: 'password' }),
        h(NumberInput),
        h(Rate),
        h(TagsInput, { modelValue: ['设计'] }, () =>
            h(TagsInputItem, { value: '设计' }, () => h(TagsInputItemDelete))),
        h(Toggle, {}, () => '加粗'),
        h(Accordion, { type: 'single' }, () =>
            h(AccordionItem, { value: 'details' }, () => h(AccordionTrigger, {}, () => '详情'))),
        h(HardcoreInput, { sound: false }),
        h(ImageCard, { src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' }),
        h(Menu, {}, () => h(MenuItem, { index: 'start' }, () => '开始')),
        h(Progress, { modelValue: SLIDER_MIDPOINT }),
        h(Textarea),
        h(TimelineDot),
        h(TreeView, { nodes: [{ id: 'source', label: '目录', children: [{ id: 'leaf', label: '文件' }] }] }),
    ]) })
    const button = wrapper.element.querySelector('button')!
    const skeleton = wrapper.element.querySelector('[aria-busy="true"]')!
    try {
        await session.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
        })
        expect(getComputedStyle(button).transitionProperty).not.toBe('none')
        expect(getComputedStyle(skeleton).animationName).toBe('pulse')
        await session.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
        })
        const moving = [...wrapper.element.querySelectorAll('*')].filter((element) => {
            const style = getComputedStyle(element)
            return style.transitionDuration !== '0s'
                && /\b(all|translate|scale|rotate|transform)\b/.test(style.transitionProperty)
        })
        expect(moving.map(element => element.getAttribute('class'))).toEqual([])
        expect(getComputedStyle(skeleton).animationName).toBe('none')
    } finally {
        await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
})
