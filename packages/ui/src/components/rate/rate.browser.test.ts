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
