import { afterEach, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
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
    await expect.element(page.getByRole('region', { name: '刮刮卡' }))
        .toHaveAccessibleDescription('按 Enter 或空格键揭晓结果。')
    expect(page.getByRole('button', { name: 'Claim reward' }).query()).toBeNull()
    await userEvent.keyboard(key)
    await expect.poll(() => completed.mock.calls.length).toBe(1)
    expect(keydowns[0]?.defaultPrevented).toBe(key === '[Space]')
    expect(card).toHaveFocus()
    await expect.element(page.getByRole('status')).toHaveTextContent('结果已揭晓。')
    await expect.element(page.getByRole('button', { name: 'Claim reward' })).toBeVisible()

    button.focus()
    await userEvent.keyboard(key)
    expect(keydowns[1]?.target).toBe(button)
    expect(keydowns[1]?.defaultPrevented).toBe(false)
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(completed).toHaveBeenCalledTimes(1)
})

it('reveals the same result after touch scratching and restores the covered state on remount', async () => {
    const round = ref(0)
    wrapper = mount(defineComponent(() => () => h('div', h(ScratchCard, {
        key: round.value,
        brushRadius: 100,
        fadeDuration: 0,
        style: { width: '100px', height: '100px' },
    }, () => h(Button, {}, () => '领取奖品')))))

    const card = page.getByRole('region', { name: '刮刮卡' })
    const prize = page.getByRole('button', { name: '领取奖品' })
    const status = page.getByRole('status')
    const canvas = () => card.element().querySelector('canvas')!
    const centerAlpha = () => canvas().getContext('2d')!.getImageData(canvas().width / 2, canvas().height / 2, 1, 1).data[3]
    await expect.poll(centerAlpha).toBe(255)
    expect(prize.query()).toBeNull()

    const rect = canvas().getBoundingClientRect()
    const pointer = { pointerType: 'touch', pointerId: 1, clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2 }
    canvas().dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }))
    canvas().dispatchEvent(new PointerEvent('pointerup', pointer))
    await expect.element(prize).toBeVisible()
    await expect.element(status).toHaveTextContent('结果已揭晓。')

    round.value++
    await nextTick()
    await expect.poll(centerAlpha).toBe(255)
    expect(prize.query()).toBeNull()
    await expect.element(status).toBeEmptyDOMElement()
    await expect.element(card).toHaveAccessibleDescription('按 Enter 或空格键揭晓结果。')
})

it('retains scratched pixels across display changes and scales them with the card', async () => {
    const visible = ref(true)
    const width = ref(200)
    const height = ref(120)
    const progress = vi.fn()
    wrapper = mount(defineComponent(() => () => h('section', {
        style: { display: visible.value ? undefined : 'none' },
    }, h(ScratchCard, {
        brushRadius: 12,
        percentage: 100,
        overlayColor: 'orange',
        style: { width: `${width.value}px`, height: `${height.value}px` },
        onProgress: progress,
    }, () => 'Scratch to reveal'))))

    const canvas = wrapper.element.querySelector('canvas')!
    const ctx = canvas.getContext('2d')!
    const alphaAt = (x: number, y: number) => ctx.getImageData(canvas.width * x, canvas.height * y, 1, 1).data[3]
    await expect.poll(() => alphaAt(0.5, 0.5)).toBe(255)
    await userEvent.click(canvas)
    const initialProgress = progress.mock.lastCall?.[0]
    expect(initialProgress).toBeGreaterThan(0)
    expect(alphaAt(0.5, 0.5)).toBe(0)

    const backBufferWidth = canvas.width
    visible.value = false
    await nextTick()
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    expect(canvas.width).toBe(backBufferWidth)

    width.value = 250
    height.value = 160
    visible.value = true
    await expect.poll(() => canvas.width).toBeGreaterThan(backBufferWidth)
    expect(alphaAt(0.5, 0.5)).toBe(0)
    expect(alphaAt(0.25, 0.5)).toBe(255)
    const bounds = canvas.getBoundingClientRect()
    await userEvent.click(canvas, { position: { x: bounds.width / 4, y: bounds.height / 2 } })
    expect(alphaAt(0.25, 0.5)).toBe(0)
    expect(progress.mock.lastCall?.[0]).toBeGreaterThan(initialProgress)
})
