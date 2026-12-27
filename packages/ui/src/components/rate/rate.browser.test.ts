import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Rate from './Rate.vue'
import '../../../dist/styles.css'

it.each(['ltr', 'rtl'])('%s 评分的半星填充、点击和方向键保持一致', async dir => {
    const value = ref(1)
    const wrapper = mount({
        render: () => h('section', { dir }, [
            h(Rate, { modelValue: value.value, allowHalf: true, 'onUpdate:modelValue': next => { value.value = next } }),
        ]),
    })
    try {
        const slider = wrapper.element.querySelector<HTMLElement>('[role="slider"]')!
        const star = slider.children[2]
        const { width, height } = star.getBoundingClientRect()
        const rtl = dir === 'rtl'
        const firstHalf = rtl ? width * 3 / 4 : width / 4
        await userEvent.click(star, { position: { x: firstHalf, y: height / 2 } })
        expect(value.value).toBe(2.5)
        const fill = star.querySelector<HTMLElement>('[data-slot="rate-fill"]')!
        await expect.poll(() => {
            const box = star.getBoundingClientRect()
            const highlight = fill.getBoundingClientRect()
            return Math.abs(highlight.width - box.width / 2) < 1
                && Math.abs(rtl ? highlight.right - box.right : highlight.left - box.left) < 1
        }).toBe(true)
        slider.focus()
        await userEvent.keyboard(rtl ? '{ArrowLeft}' : '{ArrowRight}')
        expect(value.value).toBe(3)
        expect(fill.style.width).toBe('100%')
        await userEvent.keyboard('{Home}')
        expect(value.value).toBe(0)
        expect(fill.style.width).toBe('0%')
        await userEvent.keyboard('{End}')
        expect(slider.getAttribute('aria-valuenow')).toBe('5')
        expect(fill.style.width).toBe('100%')
    } finally {
        wrapper.unmount()
    }
})

it.each(['ltr', 'rtl'])('%s 半颗图腾只裁切填充层，前景和背景轮廓重合', dir => {
    const wrapper = mount({
        render: () => h('div', { dir }, [
            h(Rate, { modelValue: 2.5, allowHalf: true, icon: 'pixel-heart' }),
        ]),
    })
    try {
        const fill = wrapper.element.querySelectorAll('[data-slot="rate-fill"]')[2]
        const background = fill.parentElement!.querySelector('svg')!.getBoundingClientRect()
        const foreground = fill.querySelector('svg')!.getBoundingClientRect()
        expect(background.width).toBeGreaterThan(0)
        expect(foreground.toJSON()).toEqual(background.toJSON())
        expect(fill.getBoundingClientRect().width).toBeCloseTo(background.width / 2)
    } finally {
        wrapper.unmount()
    }
})

const NARROW_FIELD_WIDTH = '9.25rem'
const MINIMUM_POINTER_TARGET = 24

it.each(['sm', 'md', 'lg'] as const)('评分 %s 在窄列优先保持五个完整操作位', size => {
    const wrapper = mount({
        render: () => h('div', { style: { width: NARROW_FIELD_WIDTH } }, [
            h(Rate, { size, max: 5, allowHalf: true, modelValue: 2.5 }),
        ]),
    })
    try {
        const group = wrapper.element.querySelector('[role="slider"]')!
        const stars = Array.from(group.children, cell => cell.getBoundingClientRect())
        expect(new Set(stars.map(box => box.top)).size).toBe(1)
        expect(stars.every(box => Math.min(box.width, box.height) >= MINIMUM_POINTER_TARGET)).toBe(true)
        expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth)
    } finally {
        wrapper.unmount()
    }
})

it('保留浏览器组合键和输入法按键的默认行为', () => {
    const value = ref(2)
    const wrapper = mount({
        render: () => h(Rate, { modelValue: value.value, 'onUpdate:modelValue': next => { value.value = next } }),
    })
    try {
        for (const options of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) {
            const event = new KeyboardEvent('keydown', { key: 'End', ...options, cancelable: true })
            wrapper.element.dispatchEvent(event)
            expect(event.defaultPrevented).toBe(false)
            expect(value.value).toBe(2)
        }
    } finally {
        wrapper.unmount()
    }
})
