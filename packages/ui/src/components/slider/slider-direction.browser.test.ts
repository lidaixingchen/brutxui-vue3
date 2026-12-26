import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import '../../../dist/styles.css'
import { floatingContentSideOffsets } from '@/lib/floating-content-variants'
import { mount } from '@/test/browser-mount'
import Slider from './Slider.vue'

const MIN = 0
const MAX = 100
const INITIAL_VALUE = 25
const DRAG_DISTANCE = 100
const ROOT_WIDTH = '400px'
const NARROW_VIEWPORT = { width: 320, height: 480 }

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

function centerX(element: Element) {
    const box = element.getBoundingClientRect()
    return box.left + box.width / 2
}

function getMark(root: Element, index: number) {
    return root.querySelectorAll('[data-slider-mark]')[index]
}

function expectPainted(tooltip: HTMLElement) {
    const { top, right, bottom, left } = tooltip.getBoundingClientRect()
    expect(left).toBeGreaterThanOrEqual(0)
    expect(top).toBeGreaterThanOrEqual(0)
    expect(right).toBeLessThanOrEqual(window.innerWidth)
    expect(bottom).toBeLessThanOrEqual(window.innerHeight)
    // 即使被父容器裁剪，布局矩形仍然完整。临时开启命中测试，核对四条边。
    const { pointerEvents } = tooltip.style
    const inset = Number.parseFloat(getComputedStyle(tooltip).borderTopWidth)
    const centerY = (top + bottom) / 2
    const middle = (left + right) / 2
    try {
        tooltip.style.pointerEvents = 'auto'
        for (const [x, y] of [[left + inset, centerY], [right - inset, centerY], [middle, top + inset], [middle, bottom - inset]]) {
            expect(document.elementFromPoint(x, y)).toBe(tooltip)
        }
    } finally {
        tooltip.style.pointerEvents = pointerEvents
    }
}

it.each(['horizontal', 'vertical'] as const)('%s 滑块贴近视口边缘时，提示避开滑钮和裁剪容器', async (orientation) => {
    const vertical = orientation === 'vertical'
    const value = ref([INITIAL_VALUE])
    wrapper = mount({
        render: () => h('div', {
            style: {
                position: 'fixed', top: 0, left: 0, overflow: 'hidden', transform: 'translateZ(0)',
                width: vertical ? '2rem' : '16rem',
                height: vertical ? '16rem' : '2rem',
            },
        }, [h(Slider, {
            orientation,
            modelValue: value.value,
            'onUpdate:modelValue': (values: number[]) => { value.value = values },
            showTooltip: true,
            ariaDescribedby: 'instructions',
        })]),
    })
    const slider = page.getByRole('slider')
    await expect.element(slider).toBeVisible()
    const thumb = slider.element() as HTMLElement
    thumb.focus()
    const tooltip = page.getByRole('tooltip')
    await expect.element(tooltip).toBeVisible()
    for (const key of ['[Home]', '[End]']) {
        await userEvent.keyboard(key)
        await vi.waitFor(() => {
            const text = tooltip.element() as HTMLElement
            expect(thumb.getAttribute('aria-describedby')).toBe(`instructions ${text.id}`)
            expect(text.textContent).toBe(thumb.getAttribute('aria-valuenow'))
            const box = text.getBoundingClientRect()
            const handle = thumb.getBoundingClientRect()
            expectPainted(text)
            if (vertical) expect(box.left).toBeGreaterThan(handle.right)
            else expect(box.top).toBeGreaterThan(handle.bottom)
        })
    }
})

it('纵向滑块两侧放不下完整读数时，提示换到上下方', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    const value = 1 / 3
    try {
        await page.viewport(NARROW_VIEWPORT.width, NARROW_VIEWPORT.height)
        wrapper = mount({
            render: () => h('div', {
                style: { display: 'grid', placeItems: 'center', height: '100vh' },
            }, [h(Slider, {
                orientation: 'vertical', showTooltip: true, modelValue: [value], max: 1,
                style: { width: '2rem', height: '50%' },
            })]),
        })
        const slider = page.getByRole('slider')
        await expect.element(slider).toBeVisible()
        const thumb = slider.element() as HTMLElement
        thumb.focus()
        const tooltip = page.getByRole('tooltip')
        await expect.element(tooltip).toHaveTextContent(String(value))
        await vi.waitFor(() => {
            const label = tooltip.element() as HTMLElement
            const box = label.getBoundingClientRect()
            const handle = thumb.getBoundingClientRect()
            expectPainted(label)
            expect(box.bottom < handle.top || box.top > handle.bottom).toBe(true)
        })
    } finally {
        await page.viewport(viewport.width, viewport.height)
    }
})

it('原生模态对话框内的提示显示在顶层并保留局部主题', async () => {
    wrapper = mount({
        render: () => h('dialog', {
            style: { margin: 'auto', width: '16rem', transform: 'translateZ(0)', overflow: 'hidden' },
        }, [
            h('div', { class: 'dark', style: { overflow: 'hidden', transform: 'translateZ(0)' } }, [
                h(Slider, { modelValue: [INITIAL_VALUE], showTooltip: true, marks: [MAX] }),
            ]),
        ]),
    })
    const dialog = wrapper.element as HTMLDialogElement
    dialog.showModal()
    try {
        const slider = page.getByRole('slider')
        await expect.element(slider).toBeVisible()
        const thumb = slider.element() as HTMLElement
        thumb.focus()
        const tooltip = page.getByRole('tooltip')
        await expect.element(tooltip).toBeVisible()
        const label = tooltip.element() as HTMLElement
        expectPainted(label)
        expect(getComputedStyle(label).backgroundColor).toBe(getComputedStyle(getMark(dialog, 0)).backgroundColor)
        expect(dialog.classList.contains('dark')).toBe(false)
    } finally {
        dialog.close()
    }
})

it('保持焦点切换全屏时，提示随滑钮进出全屏容器', async () => {
    const fullscreen = vi.spyOn(document, 'fullscreenElement', 'get').mockReturnValue(null)
    try {
        wrapper = mount({
            render: () => h('section', [h(Slider, { modelValue: [INITIAL_VALUE], showTooltip: true })]),
        })
        const slider = page.getByRole('slider')
        await expect.element(slider).toBeVisible()
        const thumb = slider.element() as HTMLElement
        thumb.focus()
        const tooltip = page.getByRole('tooltip')
        await expect.element(tooltip).toBeVisible()
        const host = wrapper.element
        for (const target of [host, null]) {
            fullscreen.mockReturnValue(target)
            document.dispatchEvent(new Event('fullscreenchange'))
            await expect.poll(() => host.contains(tooltip.element())).toBe(target === host)
            expect(document.activeElement).toBe(thumb)
            expectPainted(tooltip.element() as HTMLElement)
        }
    } finally {
        fullscreen.mockRestore()
    }
})

it('滚动时提示跟随焦点滑钮换边，滑钮滚出容器时收起，返回后恢复', async () => {
    const inverted = ref(false)
    wrapper = mount({
        render: () => h('div', {
            style: { position: 'fixed', inset: 0, height: '12rem', overflow: 'auto' },
        }, [
            h('div', { style: { height: '6rem' } }),
            h(Slider, { modelValue: [INITIAL_VALUE, MAX], showTooltip: true, inverted: inverted.value }),
            h('div', { style: { height: '20rem' } }),
        ]),
    })
    const scroller = wrapper.element
    await expect.poll(() => page.getByRole('slider').elements().length).toBe(2)
    const [first, last] = page.getByRole('slider').elements() as HTMLElement[]
    first.focus()
    const tooltip = page.getByRole('tooltip')
    await expect.element(tooltip).toBeVisible()
    const box = () => tooltip.element().getBoundingClientRect()
    await expect.poll(() => box().bottom).toBeLessThan(first.getBoundingClientRect().top)
    const gap = first.getBoundingClientRect().top - box().bottom
    scroller.scrollTop = first.getBoundingClientRect().top
    await expect.poll(() => box().top - first.getBoundingClientRect().bottom).toBeCloseTo(gap, 0)
    const label = tooltip.element() as HTMLElement
    expectPainted(label)
    scroller.scrollTop = scroller.scrollHeight
    await expect.poll(() => getComputedStyle(label).visibility).toBe('hidden')
    scroller.scrollTop = 0
    await expect.element(tooltip).toBeVisible()
    const origin = centerX(first)
    inverted.value = true
    await expect.poll(() => centerX(first)).toBeGreaterThan(origin)
    await expect.poll(() => Math.abs(centerX(label) - centerX(first))).toBeLessThanOrEqual(1 / window.devicePixelRatio)
    last.focus()
    await expect.element(tooltip).toHaveTextContent(String(MAX))
    await vi.waitFor(() => {
        const tip = tooltip.element() as HTMLElement
        expectPainted(tip)
        expect(box().left).toBeLessThan(centerX(last))
        expect(first.hasAttribute('aria-describedby')).toBe(false)
        expect(last.getAttribute('aria-describedby')).toBe(tip.id)
    })
})

describe('Slider vertical direction', () => {
    it.each([true, false])('inverted=%s 时刻度、选区和提示跟随滑钮', async (inverted) => {
        const value = ref([INITIAL_VALUE, MAX - INITIAL_VALUE])
        wrapper = mount({
            render: () => h('div', { class: 'dark h-80' }, [
                h(Slider, {
                    inverted,
                    orientation: 'vertical',
                    modelValue: value.value,
                    'onUpdate:modelValue': (values: number[]) => { value.value = values },
                    marks: [MIN, ...value.value, MAX],
                    showTooltip: true,
                }),
            ]),
        })
        const root = wrapper.element
        const track = getMark(root, 0).parentElement!
        await expect.poll(() => page.getByRole('slider').elements().length).toBe(value.value.length)
        const [first, last] = page.getByRole('slider').elements() as HTMLElement[]
        const center = (element: Element) => {
            const rect = element.getBoundingClientRect()
            return rect.top + rect.height / 2
        }
        const assertPosition = (thumb: HTMLElement, index: number) => {
            const radius = thumb.getBoundingClientRect().height / 2
            const target = center(thumb)
            const mark = getMark(root, index + 1)
            expect(Math.abs(center(mark) - target)).toBeLessThanOrEqual(radius)
            expect(Math.abs(center(page.getByRole('tooltip').element()) - target)).toBeLessThanOrEqual(radius)
            const fill = track.firstElementChild!.getBoundingClientRect()
            const edge = (index === 0) === inverted ? fill.top : fill.bottom
            expect(Math.abs(edge - target)).toBeLessThanOrEqual(radius)
        }
        first.focus()
        await expect.element(page.getByRole('tooltip')).toBeVisible()
        // 原语在 ResizeObserver 测出滑钮尺寸后才将端点约束到轨道内。
        await vi.waitFor(() => assertPosition(first, 0))
        const trackMark = getMark(root, 0)
        const notch = first.querySelector('[data-slider-thumb-notch]')!
        expect(getComputedStyle(notch).backgroundColor).toBe(getComputedStyle(first).color)
        const idleColor = getComputedStyle(trackMark).backgroundColor
        expect(getComputedStyle(page.getByRole('tooltip').element()).backgroundColor).toBe(idleColor)
        await userEvent.keyboard('[Home]')
        assertPosition(first, 0)
        expect(getComputedStyle(trackMark).backgroundColor).not.toBe(idleColor)
        last.focus()
        await userEvent.keyboard('[End]')
        assertPosition(last, 1)
        await userEvent.keyboard(inverted ? '[ArrowUp]' : '[ArrowDown]')
        expect(value.value[1]).toBe(MAX - 1)
        assertPosition(last, 1)
    })
})

describe('Slider horizontal direction', () => {
    it.each(['ltr', 'rtl'] as const)('aligns its marks and tooltip with the %s thumb', async dir => {
        const value = ref([INITIAL_VALUE])
        wrapper = mount({
            render: () => h(Slider, {
                dir,
                'data-testid': 'slider-drag-target',
                style: { width: ROOT_WIDTH },
                min: MIN,
                max: MAX,
                modelValue: value.value,
                'onUpdate:modelValue': (values: number[]) => { value.value = values },
                marks: [MIN, value.value[0], MAX],
                showTooltip: true,
            }),
        })
        const root = wrapper.element
        const thumb = page.getByRole('slider')
        const tooltip = page.getByRole('tooltip')
        await expect.element(thumb).toBeVisible()
        const thumbElement = thumb.element() as HTMLElement
        thumbElement.focus()

        const assertPosition = async (expected: number) => {
            await expect.element(thumb).toHaveAttribute('aria-valuenow', String(expected))
            await expect.element(tooltip).toHaveTextContent(String(expected))
            // 原语的滑块完全留在轨道内，刻度按轨道全长定位。
            const thumbRadius = thumbElement.getBoundingClientRect().width / 2
            const track = getMark(root, 1).parentElement!
            const border = Number.parseFloat(getComputedStyle(track).borderLeftWidth)
            const tolerance = thumbRadius + border
            await expect.poll(() => Math.abs(centerX(getMark(root, 1)) - centerX(thumbElement))).toBeLessThanOrEqual(tolerance)
            await vi.waitFor(() => {
                const label = tooltip.element() as HTMLElement
                const inset = label.getBoundingClientRect().width / 2 + floatingContentSideOffsets.tooltip
                const target = Math.min(window.innerWidth - inset, Math.max(inset, centerX(thumbElement)))
                expect(Math.abs(centerX(label) - target)).toBeLessThanOrEqual(1 / window.devicePixelRatio)
                expectPainted(label)
            })
        }

        const minMark = centerX(getMark(root, 0))
        const maxMark = centerX(getMark(root, 2))
        expect(Math.sign(maxMark - minMark)).toBe(dir === 'ltr' ? 1 : -1)
        await assertPosition(INITIAL_VALUE)

        await userEvent.keyboard('{Home}')
        await assertPosition(MIN)
        await userEvent.keyboard('{End}')
        await assertPosition(MAX)
        await userEvent.keyboard(dir === 'ltr' ? '{ArrowLeft}' : '{ArrowRight}')
        await assertPosition(MAX - 1)

        await userEvent.hover(thumb)
        await commands.pressPrimaryPointer()
        try {
            const locator = page.getByTestId('slider-drag-target')
            const bounds = root.getBoundingClientRect()
            const initialX = centerX(thumbElement) - bounds.left
            const direction = dir === 'ltr' ? -1 : 1
            await userEvent.hover(locator, { position: { x: initialX + direction, y: bounds.height / 2 } })
            await userEvent.hover(locator, { position: { x: initialX + direction * DRAG_DISTANCE, y: bounds.height / 2 } })
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(value.value[0]).toBeLessThan(MAX - 1)
        expect(value.value[0]).toBeGreaterThan(MIN)
        await assertPosition(value.value[0])
    })
})

const MINIMUM_TARGET_PX = 24
const VERTICAL_HEIGHT = '16rem'

describe('滑钮与轨道的交互区域', () => {
    it.each(['sm', 'default', 'lg'] as const)('%s 滑钮在两个方向都与轨道居中且保留点击区域', async size => {
        wrapper = mount({
            render: () => h('div', { style: { width: ROOT_WIDTH } }, [
                h(Slider, { size, modelValue: [INITIAL_VALUE], marks: [INITIAL_VALUE] }),
                h('div', { style: { height: VERTICAL_HEIGHT } }, [
                    h(Slider, { size, orientation: 'vertical', modelValue: [INITIAL_VALUE], marks: [INITIAL_VALUE] }),
                ]),
            ]),
        })
        for (const thumb of wrapper.element.querySelectorAll<HTMLElement>('[role="slider"]')) {
            await expect.element(thumb).toBeVisible()
            const root = thumb.parentElement!
            const track = root.querySelector('[data-slider-mark]')!.parentElement!
            const vertical = thumb.getAttribute('aria-orientation') === 'vertical'
            const box = thumb.getBoundingClientRect()
            const outer = root.getBoundingClientRect()
            const bar = track.getBoundingClientRect()
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX)
            if (vertical) {
                expect(box.left + box.right).toBeCloseTo(bar.left + bar.right)
                expect(box.left).toBeGreaterThan(outer.left)
                expect(box.right).toBeLessThan(outer.right)
                expect(outer.width).toBeLessThan(wrapper.element.clientWidth)
            } else {
                expect(box.top + box.bottom).toBeCloseTo(bar.top + bar.bottom)
                expect(box.top).toBeGreaterThan(outer.top)
                expect(box.bottom).toBeLessThan(outer.bottom)
            }
        }
    })

    it('跟随父容器切换方向，显式指定的滑块保持自身方向', async () => {
        const dir = ref<'ltr' | 'rtl'>('rtl')
        const value = ref([INITIAL_VALUE])
        wrapper = mount({
            render: () => h('div', { dir: dir.value, style: { width: ROOT_WIDTH } }, [
                h(Slider, {
                    modelValue: value.value, marks: [MIN, MAX],
                    'onUpdate:modelValue': (next: number[]) => { value.value = next },
                }),
                h(Slider, { dir: 'ltr', modelValue: [INITIAL_VALUE] }),
            ]),
        })
        const [inherited, explicit] = wrapper.element.querySelectorAll<HTMLElement>('[role="slider"]')
        await expect.element(inherited!).toBeVisible()
        await expect.element(explicit!).toBeVisible()
        const root = inherited!.parentElement!
        await expect.poll(() => centerX(inherited!)).toBeGreaterThan(centerX(explicit!))
        expect(centerX(getMark(root, 0))).toBeGreaterThan(centerX(getMark(root, 1)))
        inherited!.focus()
        await userEvent.keyboard('{ArrowLeft}')
        expect(value.value[0]).toBe(INITIAL_VALUE + 1)
        dir.value = 'ltr'
        await expect.poll(() => centerX(getMark(root, 0)) < centerX(getMark(root, 1))).toBe(true)
        await userEvent.keyboard('{ArrowLeft}')
        expect(value.value[0]).toBe(INITIAL_VALUE)
    })
})
