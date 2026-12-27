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

it('画布按内边距框对齐，缩放下快速单指划动连续且保留换色前的刮痕', async () => {
    const color = ref('red')
    const progress = vi.fn()
    wrapper = mount(defineComponent(() => () => h(ScratchCard, {
        overlayColor: color.value, brushRadius: 6, percentage: 100, onProgress: progress,
        style: { width: '240px', height: '120px', transform: 'scale(0.75)' },
    })))
    const surface = wrapper.element
    const canvas = surface.querySelector('canvas')!
    expect(canvas.offsetWidth).toBe(surface.clientWidth)
    expect(canvas.offsetHeight).toBe(surface.clientHeight)
    const ctx = canvas.getContext('2d')!
    const pixel = (x: number, y: number) => [...ctx.getImageData(x * canvas.width, y * canvas.height, 1, 1).data]
    await expect.poll(() => pixel(0.5, 0.8)).toEqual([255, 0, 0, 255])
    const rect = canvas.getBoundingClientRect()
    const send = (type: string, pointerId: number, x: number, y: number, button = 0) => {
        canvas.dispatchEvent(new PointerEvent(type, {
            pointerType: 'touch', pointerId, button, buttons: 1,
            clientX: rect.x + x * rect.width, clientY: rect.y + y * rect.height,
        }))
    }
    send('pointerdown', 1, 0.5, 0.8, 2)
    send('pointerup', 1, 0.5, 0.8, 2)
    send('pointerdown', 2, 0.1, 0.5)
    send('pointermove', 3, 0.5, 0.8)
    send('pointerup', 3, 0.5, 0.8)
    send('pointermove', 2, 0.9, 0.5)
    send('pointerup', 2, 0.9, 0.5)
    expect(pixel(0.5, 0.8)).toEqual([255, 0, 0, 255])
    for (const x of [0.1, 0.5, 0.9]) expect(pixel(x, 0.5)[3]).toBe(0)
    // 半径 6 像素、横跨 80% 宽度的笔迹，覆盖约 9% 的卡面。
    expect(progress.mock.lastCall?.[0]).toBeGreaterThanOrEqual(7)
    expect(progress.mock.lastCall?.[0]).toBeLessThanOrEqual(11)
    color.value = 'blue'
    await nextTick()
    expect(pixel(0.5, 0.5)[3]).toBe(0)
    expect(pixel(0.5, 0.8)).toEqual([0, 0, 255, 255])
})

it('合并外部说明，重置奖品时恢复焦点和键盘提示', async () => {
    const card = ref<InstanceType<typeof ScratchCard>>()
    const label = '满额赠礼'
    wrapper = mount(defineComponent(() => () => h('div', [
        h('span', { id: 'offer' }, label),
        h(ScratchCard, { ref: card, 'aria-describedby': 'offer', fadeDuration: 0 }, () =>
            h(Button, () => '领取')),
    ])))
    const region = page.getByRole('region')
    await expect.element(region).toHaveAccessibleDescription('按 Enter 或空格键揭晓结果。 ' + label)
    card.value?.revealAll()
    await expect.element(region).toHaveAccessibleDescription(label)
    await expect.element(region).toHaveAttribute('tabindex', '-1')
    const reward = page.getByRole('button', { name: '领取' })
    await userEvent.click(reward)
    card.value?.reset()
    await expect.element(region).toHaveFocus()
    await expect.element(region).toHaveAttribute('tabindex', '0')
    expect(reward.query()).toBeNull()
    await expect.element(region).toHaveAccessibleDescription('按 Enter 或空格键揭晓结果。 ' + label)
})
