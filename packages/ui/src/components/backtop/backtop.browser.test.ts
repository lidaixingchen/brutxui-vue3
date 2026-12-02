import { afterEach, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Backtop from './Backtop.vue'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

it('updates the button at a stationary scroll offset when the threshold changes', async () => {
    const scrollOffset = 80
    const lowThreshold = 20
    const highThreshold = 200
    const visibilityHeight = ref(lowThreshold)
    wrapper = mount(defineComponent(() => () => h('div', [
        h('div', {
            id: 'backtop-scroll-target',
            style: { height: '100px', overflowY: 'auto' },
        }, h('div', { style: { height: '400px' } })),
        h(Backtop, { target: '#backtop-scroll-target', visibilityHeight: visibilityHeight.value }),
    ])))

    const target = wrapper.element.querySelector<HTMLElement>('#backtop-scroll-target')!
    const button = () => wrapper?.element.querySelector('button')
    const scrolled = new Promise<void>((resolve) => {
        target.addEventListener('scroll', () => resolve(), { once: true })
    })
    target.scrollTop = scrollOffset
    await scrolled
    await nextTick()
    expect(button()).toBeTruthy()

    visibilityHeight.value = highThreshold
    await expect.poll(button).toBeNull()
    visibilityHeight.value = lowThreshold
    await nextTick()
    expect(button()).toBeTruthy()
    expect(target.scrollTop).toBe(scrollOffset)
})
