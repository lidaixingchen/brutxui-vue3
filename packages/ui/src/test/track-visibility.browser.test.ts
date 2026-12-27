import { afterEach, expect, it } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import ColorPicker from '@/components/color-picker/ColorPicker.vue'
import ColorPickerPanel from '@/components/color-picker/ColorPickerPanel.vue'
import Progress from '@/components/progress/Progress.vue'
import Slider from '@/components/slider/Slider.vue'
import Switch from '@/components/switch/Switch.vue'
import { mount } from './browser-mount'
import '../../dist/styles.css'

const session = () => cdp() as unknown as {
    send(method: string, params: Record<string, unknown>): Promise<unknown>
}
let wrapper: ReturnType<typeof mount> | undefined

afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    await session().send('Emulation.setEmulatedMedia', { features: [] })
})

it.each(['ltr', 'rtl'] as const)('开关和进度条遵循最近的 %s 排版方向', async (dir) => {
    const checked = ref(false)
    const outer = dir === 'rtl' ? 'ltr' : 'rtl'
    const progress = 25
    wrapper = mount({
        render: () => h('div', { dir: outer }, [
            h('section', { dir }, [
                h(Switch, {
                    ariaLabel: '通知',
                    modelValue: checked.value,
                    'onUpdate:modelValue': (value: boolean) => { checked.value = value },
                }),
                h(Progress, { modelValue: progress, 'aria-label': '进度' }),
            ]),
        ]),
    })
    const toggle = wrapper.element.querySelector<HTMLElement>('[role="switch"]')!
    const thumb = toggle.querySelector('[data-slot="switch-thumb"]')!
    const gaps = () => {
        const track = toggle.getBoundingClientRect()
        const rect = thumb.getBoundingClientRect()
        const left = rect.left - track.left
        const right = track.right - rect.right
        return dir === 'rtl' ? [right, left] : [left, right]
    }
    expect(toggle.scrollWidth).toBe(toggle.clientWidth)
    const [start, end] = gaps()
    expect(start).toBeGreaterThan(0)
    expect(start).toBeLessThan(end)
    toggle.focus()
    await userEvent.keyboard('[Space]')
    await expect.element(toggle).toHaveAttribute('aria-checked', 'true')
    await expect.poll(gaps).toEqual([end, start])
    expect(toggle.scrollWidth).toBe(toggle.clientWidth)

    const bar = wrapper.element.querySelector<HTMLElement>('[role="progressbar"]')!
    const track = bar.getBoundingClientRect()
    const fill = bar.firstElementChild!.getBoundingClientRect()
    const visible = dir === 'rtl' ? track.right - fill.left : fill.right - track.left
    expect(visible - bar.clientLeft).toBeCloseTo(bar.clientWidth * progress / 100, 0)
})

it.each(['sm', 'default', 'lg'] as const)('开关 %s 为两种状态预留相同的文字空间', async size => {
    const checked = ref(false)
    wrapper = mount({
        render: () => h('div', [
            h(Switch, {
                size, showLabels: true, ariaLabel: '同步',
                checkedLabel: '开', uncheckedLabel: 'OFF',
                modelValue: checked.value,
                'onUpdate:modelValue': (value: boolean) => { checked.value = value },
            }),
            h(Switch, { size, showLabels: true, ariaLabel: '通知' }),
            h(Switch, { size, ariaLabel: '提醒' }),
        ]),
    })
    const [toggle, marked, plain] = wrapper.element.querySelectorAll<HTMLButtonElement>('[role="switch"]')
    const thumb = toggle!.querySelector<HTMLElement>('[data-slot="switch-thumb"]')!
    const label = thumb.querySelector<HTMLElement>('[aria-hidden="true"]')!
    const width = toggle!.offsetWidth
    const expectLabel = (text: string) => {
        expect(toggle!.scrollWidth).toBe(toggle!.clientWidth)
        expect(label.textContent).toBe(text)
        const style = getComputedStyle(label)
        expect(style.overflowY).toBe('visible')
        expect(style.overflowX).toBe('clip')
        expect(label.scrollWidth).toBe(label.clientWidth)
        expect(label.scrollHeight).toBeLessThanOrEqual(thumb.clientHeight)
        expect(label.offsetWidth).toBeLessThanOrEqual(thumb.clientWidth)
    }
    expect(marked!.offsetWidth).toBe(plain!.offsetWidth)
    expectLabel('OFF')
    toggle!.focus()
    await userEvent.keyboard('[Space]')
    await expect.element(toggle!).toHaveAttribute('aria-checked', 'true')
    expectLabel('开')
    expect(toggle!.offsetWidth).toBe(width)
})

it.each(['active', 'none'])('强制颜色为 %s 时保留真实色值，区分预设色选择与焦点', async value => {
    await session().send('Emulation.setEmulatedMedia', {
        features: [{ name: 'forced-colors', value }, { name: 'prefers-reduced-motion', value: 'reduce' }],
    })
    const modelValue = '#06d6a0'
    const presets = [modelValue, '#ef476f']
    wrapper = mount({
        render: () => h('div', [
            h(ColorPicker, { modelValue }),
            h(ColorPickerPanel, { modelValue, presets, showHistory: false, showAlpha: true }),
        ]),
    })
    const root = wrapper.element
    const panel = root.querySelector('[role="dialog"]')!
    const [pad, hue, alpha] = panel.querySelectorAll('[role="slider"]')
    for (const track of [pad!.firstElementChild!, pad!.children[1]!, hue!, alpha!]) {
        expect(getComputedStyle(track).backgroundImage).toContain('gradient')
    }
    const selected = panel.querySelector<HTMLElement>('[aria-pressed="true"]')!
    const next = panel.querySelector<HTMLElement>('[aria-pressed="false"]')!
    const color = getComputedStyle(selected).backgroundColor
    expect(color).not.toBe(getComputedStyle(next).backgroundColor)
    expect(getComputedStyle(root.querySelector('[role="combobox"]')!.firstElementChild!).backgroundColor).toBe(color)
    expect(getComputedStyle(panel.lastElementChild!.firstElementChild!).backgroundColor).toBe(color)
    expect(getComputedStyle(panel.querySelector('input')!).forcedColorAdjust).toBe('auto')
    selected.focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(next)
    expect(getComputedStyle(selected, '::after').content).not.toBe('none')
    expect(getComputedStyle(next, '::after').content).toBe('none')
    if (value === 'active') {
        const focus = getComputedStyle(next)
        expect(focus.outlineStyle).toBe('solid')
        expect(focus.outlineColor).not.toBe('rgba(0, 0, 0, 0)')
    }
})

it('强制颜色下开关滑钮、进度填充和滑块选区均可辨认', async () => {
    await session().send('Emulation.setEmulatedMedia', {
        features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }],
    })
    wrapper = mount({
        render: () => h('div', [
            h(Switch, { ariaLabel: '通知', showLabels: true }),
            h(Switch, { ariaLabel: '同步', modelValue: true }),
            h(Progress, { modelValue: 60, pattern: 'hazard', 'aria-label': '进度' }),
            h(Slider, { modelValue: [20, 60], marks: [40], ariaLabel: '时间范围' }),
        ]),
    })
    const root = wrapper.element
    const background = (element: Element) => getComputedStyle(element).backgroundColor
    for (const thumb of root.querySelectorAll('[data-slot="switch-thumb"]')) {
        expect(background(thumb)).not.toBe(background(thumb.parentElement!))
        if (thumb.firstElementChild) expect(getComputedStyle(thumb.firstElementChild).color).not.toBe(background(thumb))
    }
    const progress = root.querySelector('[role="progressbar"]')!
    const indicator = progress.firstElementChild!
    expect(background(indicator)).not.toBe(background(progress))
    expect(getComputedStyle(indicator).backgroundImage).toBe('none')
    const mark = root.querySelector('[data-slider-mark]')!
    const track = mark.parentElement!
    expect(background(track.firstElementChild!)).not.toBe(background(track))
    expect(background(mark)).not.toBe(background(track))
    const notch = root.querySelector('[data-slider-thumb-notch]')!
    expect(background(notch)).not.toBe(background(notch.parentElement!))
})

it.each(['ltr', 'rtl'] as const)('%s 待定进度沿阅读方向滑动，减少动态效果时静止居中', async dir => {
    const motion = (value: string) => session().send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value }],
    })
    await motion('no-preference')
    wrapper = mount(Progress, { props: { indeterminate: true, dir, 'aria-label': '上传中' } })
    const bar = wrapper.element
    const fill = bar.firstElementChild!
    const animation = fill.getAnimations().find(item => item instanceof CSSAnimation)!
    animation.pause()
    const duration = Number(animation.effect!.getComputedTiming().duration)
    const position = (fraction: number) => {
        animation.currentTime = duration * fraction
        return fill.getBoundingClientRect().left
    }
    const delta = position(0.75) - position(0.25)
    expect(Math.sign(delta)).toBe(dir === 'ltr' ? 1 : -1)
    await motion('reduce')
    await expect.poll(() => fill.getAnimations().length).toBe(0)
    const track = bar.getBoundingClientRect()
    const rect = fill.getBoundingClientRect()
    expect(rect.width).toBeGreaterThan(0)
    expect(rect.left - track.left).toBeCloseTo(track.right - rect.right, 0)
})
