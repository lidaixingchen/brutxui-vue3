import { afterEach, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import Button from '../button/Button.vue'
import ScratchCard from './ScratchCard.vue'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

it('repaints from the local theme while retaining the scratched area', async () => {
    wrapper = mount(defineComponent(() => () => h('section', { class: 'theme-pastel' }, [
        h(ScratchCard, { style: { width: '180px', height: '96px' } }, () => 'Scratch to reveal'),
    ])))

    const scope = wrapper.element as HTMLElement
    const canvas = scope.querySelector('canvas')!
    const ctx = canvas.getContext('2d')!
    const edge = () => Array.from(ctx.getImageData(4, 4, 1, 1).data)
    const centerAlpha = () => ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3]

    await expect.poll(() => centerAlpha()).toBe(255)
    const oldColor = edge()
    await userEvent.click(canvas)
    await expect.poll(() => centerAlpha()).toBe(0)

    scope.classList.add('dark')
    await expect.poll(edge).not.toEqual(oldColor)
    expect(centerAlpha()).toBe(0)
})

it.each(['[Enter]', '[Space]'])('reveals the card and activates its slot button with %s', async (key) => {
    const completed = vi.fn()
    const clicked = vi.fn()
    const keydowns: KeyboardEvent[] = []

    wrapper = mount(defineComponent(() => () => h('div', {
        onKeydown: (event: KeyboardEvent) => keydowns.push(event),
    }, h(ScratchCard, { fadeDuration: 0, onCompleted: completed }, () =>
        h(Button, { onClick: clicked }, () => 'Claim reward'),
    ))))

    const card = wrapper.element.querySelector<HTMLElement>('[role="region"]')!
    const button = card.querySelector('button')!
    card.focus()
    await userEvent.keyboard(key)
    await expect.poll(() => completed.mock.calls.length).toBe(1)
    expect(keydowns[0]?.defaultPrevented).toBe(key === '[Space]')

    button.focus()
    await userEvent.keyboard(key)
    expect(keydowns[1]?.target).toBe(button)
    expect(keydowns[1]?.defaultPrevented).toBe(false)
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(completed).toHaveBeenCalledTimes(1)
})
