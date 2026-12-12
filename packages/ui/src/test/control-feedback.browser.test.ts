import { afterEach, describe, expect, it, vi } from 'vitest'
import { cdp, commands, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { mount } from './browser-mount'
import Button from '@/components/button/Button.vue'
import CardWindowHeader from '@/components/card-window-header/CardWindowHeader.vue'
import Checkbox from '@/components/checkbox/Checkbox.vue'
import Pagination from '@/components/pagination/Pagination.vue'
import RadioGroup from '@/components/radio-group/RadioGroup.vue'
import RadioGroupItem from '@/components/radio-group/RadioGroupItem.vue'
import Skeleton from '@/components/skeleton/Skeleton.vue'
import Slider from '@/components/slider/Slider.vue'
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

it('减少动态效果时按钮即时响应，骨架屏保持静止', async () => {
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    wrapper = mount({ render: () => h('div', [h(Button, {}, () => '继续'), h(Skeleton)]) })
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
        expect(getComputedStyle(button).transitionProperty).toBe('none')
        expect(getComputedStyle(skeleton).animationName).toBe('none')
    } finally {
        await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
})
