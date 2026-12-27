import { test, expect } from 'vitest'
import { cdp } from '@vitest/browser/context'
import { h } from 'vue'
import Button from '../button/Button.vue'
import GlitchText from './GlitchText.vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'

async function emulateReducedMotion(value: 'reduce' | 'no-preference') {
    const session = cdp() as unknown as {
        send(method: string, params?: Record<string, unknown>): Promise<unknown>
    }
    await session.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value }],
    })
}

test('hides pseudo-elements when prefers-reduced-motion is reduce', async () => {
    await emulateReducedMotion('reduce')

    const wrapper = mount(GlitchText, {
        props: { text: 'BrutxUI', trigger: 'none' },
        attachTo: document.body,
    })

    const element = wrapper.element as HTMLElement
    element.classList.add('is-glitching')

    const beforeStyle = window.getComputedStyle(element, '::before')
    expect(beforeStyle.display).toBe('none')

    wrapper.unmount()
})

test('shows pseudo-elements when prefers-reduced-motion is no-preference', async () => {
    await emulateReducedMotion('no-preference')

    const wrapper = mount(GlitchText, {
        props: { text: 'BrutxUI', trigger: 'none' },
        attachTo: document.body,
    })

    const element = wrapper.element as HTMLElement
    element.classList.add('is-glitching')

    const beforeStyle = window.getComputedStyle(element, '::before')
    expect(beforeStyle.display).not.toBe('none')

    wrapper.unmount()
})

const narrowWidth = '9rem'
const heading = 'MARKET STUDIO'

test.each(['horizontal', 'vertical', 'both'] as const)('%s 重影留在文字和按钮的布局边界内', async direction => {
    await emulateReducedMotion('no-preference')
    const wrapper = mount({
        render: () => h('div', { style: { width: narrowWidth } }, [
            h('div', { style: { overflow: 'auto' } }, [
                h(GlitchText, { direction, trigger: 'click', text: heading, class: 'text-3xl' }),
            ]),
            h('div', { style: { overflow: 'auto' } }, [
                h(Button, { effect: 'glitch', glitchDirection: direction, glitchTrigger: 'click', class: 'w-full' }, () => heading),
            ]),
        ]),
    })
    try {
        for (const track of wrapper.element.children) {
            const control = track.firstElementChild as HTMLElement
            const idle = control.getBoundingClientRect()
            control.click()
            await expect.poll(() => getComputedStyle(control, '::before').animationName).not.toBe('none')
            expect(getComputedStyle(control).animationName).toBe('none')
            expect(control.getBoundingClientRect().toJSON()).toEqual(idle.toJSON())
            expect(track.scrollWidth).toBe(track.clientWidth)
            expect(track.scrollHeight).toBe(track.clientHeight)
        }
    } finally {
        wrapper.unmount()
    }
})
