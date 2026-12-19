import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Slider from './Slider.vue'

const MIN = 0
const MAX = 100
const INITIAL_VALUE = 25
const DRAG_DISTANCE = 100
const ROOT_WIDTH = '400px'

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
            await expect.poll(() => Math.abs(centerX(tooltip.element()) - centerX(thumbElement))).toBeLessThanOrEqual(tolerance)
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
