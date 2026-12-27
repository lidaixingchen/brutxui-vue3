import { expect, it } from 'vitest'
import { h, KeepAlive, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { Button } from '../button'
import NoiseBackground from './NoiseBackground.vue'
import '../../../dist/styles.css'

it('装饰纹理保留圆角和边缘按钮的实际命中区域', () => {
    const wrapper = mount({
        render: () => h(NoiseBackground, {
            style: { margin: '2rem', borderRadius: '1rem' },
        }, () => h(Button, { style: { marginInlineStart: '-1rem' } }, () => '印样')),
    })
    try {
        const surface = wrapper.element
        const button = wrapper.element.querySelector('button')!
        const { left, top, height } = button.getBoundingClientRect()
        const middle = (left + surface.getBoundingClientRect().left) / 2
        expect(middle).toBeLessThan(surface.getBoundingClientRect().left)
        expect(button.contains(document.elementFromPoint(middle, top + height / 2))).toBe(true)
        expect(getComputedStyle(wrapper.element.querySelector('svg')!).borderRadius).toBe(getComputedStyle(surface).borderRadius)
        expect(getComputedStyle(surface).isolation).toBe('isolate')
    } finally {
        wrapper.unmount()
    }
})

it('滚出视口和缓存停用时恢复基础频率，重新可见时播放', async () => {
    const active = ref(true)
    const frequency = 0.15
    const wrapper = mount({
        render: () => h('div', { style: { height: '5rem', overflow: 'auto' } }, [
            h(KeepAlive, null, () => active.value
                ? h(NoiseBackground, { animated: true, frequency, style: { height: '4rem' } })
                : null),
            h('div', { style: { height: '10rem' } }),
        ]),
    })
    try {
        const element = wrapper.element.querySelector('feTurbulence')!
        const current = () => Number(element.getAttribute('baseFrequency'))
        await expect.poll(current).not.toBe(frequency)
        wrapper.element.scrollTop = wrapper.element.scrollHeight
        await expect.poll(current).toBe(frequency)
        wrapper.element.scrollTop = 0
        await expect.poll(current).not.toBe(frequency)
        active.value = false
        await nextTick()
        expect(current()).toBe(frequency)
        active.value = true
        await expect.poll(current).not.toBe(frequency)
    } finally {
        wrapper.unmount()
    }
})
