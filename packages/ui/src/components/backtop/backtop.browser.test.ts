import { afterEach, expect, it, vi } from 'vitest'
import { cdp } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Backtop from './Backtop.vue'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

it('减少动态效果时立即回到顶部，覆盖滚动容器的平滑设置', async () => {
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    try {
        await session.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
        })
        wrapper = mount(defineComponent(() => () => h('div', {
            id: 'backtop-reduced', style: { height: '100px', overflowY: 'auto', scrollBehavior: 'smooth' },
        }, [
            h('div', { style: { height: '400px' } }),
            h(Backtop, { target: '#backtop-reduced', visibilityHeight: 20 }),
        ])))
        const target = wrapper.element
        target.scrollTo({ top: 80, behavior: 'instant' })
        await expect.poll(() => target.querySelector('button')).toBeTruthy()
        target.querySelector('button')!.click()
        expect(target.scrollTop).toBe(0)
    } finally {
        await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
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

it('rebinds to existing scroll targets as selector attributes change', async () => {
    const scrollOffset = 80
    const visibilityHeight = 20
    const active = ref(false)
    const scrollStyle = { height: '100px', overflowY: 'auto' }
    const spacer = () => h('div', { style: { height: '400px' } })

    wrapper = mount(defineComponent(() => () => h('div', [
        h('div', { 'data-active': active.value, style: scrollStyle }, spacer()),
        h('div', { 'data-active': !active.value, style: scrollStyle }, spacer()),
        h(Backtop, { target: '[data-active="true"]', visibilityHeight }),
    ])))

    const [first, second] = wrapper.element.querySelectorAll<HTMLElement>('[data-active]')
    const firstScroll = vi.spyOn(first, 'scrollTo')
    const secondScroll = vi.spyOn(second, 'scrollTo')
    const button = () => wrapper?.element.querySelector('button')
    first.scrollTop = scrollOffset
    await expect.poll(button).toBeNull()

    active.value = true
    await expect.poll(button).toBeTruthy()
    button()!.click()
    expect(firstScroll).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(secondScroll).not.toHaveBeenCalled()

    active.value = false
    await expect.poll(button).toBeNull()
})

it('does not rebind a selector in response to its own button appearing', async () => {
    const scrollOffset = 80
    const visibilityHeight = 20

    wrapper = mount(defineComponent(() => () => h('div', {
        id: 'backtop-self-observation',
        style: { height: '100px', overflowY: 'auto' },
    }, [
        h('div', { style: { height: '400px' } }),
        h(Backtop, { target: '#backtop-self-observation:not(:has(button))', visibilityHeight }),
    ])))

    const target = wrapper.element
    const removeListener = vi.spyOn(target, 'removeEventListener')
    const scrollTo = vi.spyOn(target, 'scrollTo')
    target.scrollTop = scrollOffset
    await expect.poll(() => target.querySelector('button')).toBeTruthy()
    target.querySelector('button')!.click()

    expect(removeListener).not.toHaveBeenCalled()
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
})

it.each([true, false])('回到顶部后在滚动区和业务目标之间保留正确焦点，业务接管 %s', async redirected => {
    const visibilityHeight = 20
    const id = 'backtop-focus-target'
    const onClick = () => {
        if (redirected) wrapper?.element.querySelector<HTMLElement>('a')?.focus()
    }
    wrapper = mount(defineComponent(() => () => h('div', [
        h('a', { href: '#content' }, '内容'),
        h('div', { id, tabindex: 0, style: { height: '100px', overflowY: 'auto' } },
            h('div', { style: { height: '400px' } })),
        h(Backtop, { target: '#'+id, visibilityHeight, onClick }),
    ])))
    const target = wrapper.element.querySelector<HTMLElement>('#'+id)!
    target.scrollTop = target.scrollHeight
    const button = () => wrapper?.element.querySelector('button')
    await expect.poll(button).toBeTruthy()
    button()!.focus()
    button()!.click()
    expect(document.activeElement).toBe(redirected ? wrapper.element.querySelector('a') : target)
})
