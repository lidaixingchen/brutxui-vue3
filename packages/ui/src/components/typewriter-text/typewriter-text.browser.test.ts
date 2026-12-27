import { expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import TypewriterText from './TypewriterText.vue'
import '../../../dist/styles.css'

it('完整语义和占位在逐字显示、暂停与完成时保持稳定', async () => {
    const text = '👩🏽‍💻 New edition\n印刷市集 · 留一张纪念'
    const paused = ref(false)
    const completed = vi.fn()
    const speed = ref(120)
    const wrapper = mount({
        render: () => h('div', { style: { width: '9rem' } }, [
            h(TypewriterText, { text, class: 'p-4', speed: speed.value, paused: paused.value, onComplete: completed }),
            h('p', '下一段'),
        ]),
    })
    try {
        const region = wrapper.element.querySelector('[aria-live="polite"]')!
        const below = wrapper.element.querySelector('p')!
        const first = below.getBoundingClientRect().top
        const prefix = () => wrapper.element.querySelector('[aria-hidden="true"]')?.firstChild?.textContent
        await expect.poll(prefix).toBe('👩🏽‍💻')
        paused.value = true
        await nextTick()
        expect(region.textContent).toBe(text)
        const layer = wrapper.element.querySelector('[aria-hidden="true"]')!
        expect(layer.getBoundingClientRect().left).toBe(region.getBoundingClientRect().left)
        expect(getComputedStyle(wrapper.element.querySelector('.animate-blink')!).animationPlayState).toBe('paused')
        expect(below.getBoundingClientRect().top).toBe(first)
        speed.value = 0
        await nextTick()
        expect(completed).toHaveBeenCalledTimes(1)
        expect(wrapper.element.querySelector('[aria-hidden="true"]')).toBeNull()
        expect(region.textContent).toBe(text)
        expect(below.getBoundingClientRect().top).toBe(first)
    } finally {
        wrapper.unmount()
    }
})
