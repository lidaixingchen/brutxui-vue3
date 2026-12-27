import { expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { createSSRApp, h, nextTick, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import BeforeAfter from './BeforeAfter.vue'

const images = { before: imageSource(640, 360), after: imageSource(640, 360) }

function imageSource(width: number, height: number) {
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>`)}`
}

it('uses the preloaded image dimensions during hydration and updates after loading a replacement', async () => {
    const landscape = imageSource(800, 450)
    const portrait = imageSource(480, 640)
    const before = ref(landscape)
    const value = ref(0)
    const Root = {
        setup: () => () => h(BeforeAfter, {
            before: before.value, after: landscape, modelValue: value.value, orientation: 'vertical',
            style: { width: '234px' },
        }),
    }
    const app = createSSRApp(Root)
    const host = document.body.appendChild(document.createElement('div'))
    try {
        host.innerHTML = await renderToString(createSSRApp(Root))
        const root = host.firstElementChild as HTMLElement
        const preloaded = root.querySelector('img')!
        await preloaded.decode()
        expect(root.style.aspectRatio).toBe('9 / 16')

        app.mount(host)
        await expect.poll(() => root.style.aspectRatio).toBe('800 / 450')
        expect(root.querySelector('img')).toBe(preloaded)

        before.value = portrait
        await nextTick()
        const replacement = root.querySelector('img')!
        expect(root.style.aspectRatio).toBe('800 / 450')
        await replacement.decode()
        await expect.poll(() => root.style.aspectRatio).toBe('480 / 640')
        const line = root.querySelector<HTMLElement>('.bg-brutal-fg')!
        for (const percent of [0, 50, 100]) {
            value.value = percent
            await nextTick()
            const bounds = replacement.getBoundingClientRect()
            expect(bounds.height).toBeGreaterThan(0)
            const expected = bounds.top + bounds.height * percent / 100
            await expect.poll(() => {
                const rect = line.getBoundingClientRect()
                return Math.round(rect.top + rect.height / 2 - expected)
            }).toBe(0)
        }
    } finally {
        app.unmount()
        host.remove()
    }
})

it('底图失败时使用可用图片的完整比例，恢复后保留原分割点', async () => {
    const unavailable = 'data:image/png;base64,'
    const before = ref(unavailable)
    const portrait = imageSource(480, 640)
    const landscape = imageSource(800, 450)
    const position = 32.5
    const comparison = mount({
        setup: () => () => h(BeforeAfter, {
            before: before.value, after: portrait, beforeAlt: '草稿', afterAlt: '成图',
            modelValue: position, style: { width: '18rem' },
        }),
    })
    try {
        const root = comparison.element as HTMLElement
        await expect.poll(() => root.style.aspectRatio).toBe('480 / 640')
        expect(root.querySelector('input')).toBeNull()
        const remaining = root.querySelector('img')!
        expect(remaining.alt).toBe('成图')
        expect(getComputedStyle(remaining.parentElement!).clipPath).toBe('none')
        const status = page.getByRole('status')
        await expect.element(status).toHaveTextContent('草稿')
        before.value = landscape
        await expect.element(page.getByRole('slider')).toHaveValue(String(position))
        expect(root.style.aspectRatio).toBe('800 / 450')
        expect(root.querySelector('img[alt="成图"]')).toBe(remaining)
        await expect.element(status).not.toBeInTheDocument()
    } finally {
        comparison.unmount()
    }
})

it.each(['horizontal', 'vertical'] as const)('%s 极窄画布在两端完整容纳手柄与图标', async orientation => {
    const value = ref(0)
    const comparison = mount({
        setup: () => () => h(BeforeAfter, {
            ...images, orientation, modelValue: value.value, iconSize: '2xl',
            style: { width: '5rem' },
        }),
    })
    try {
        const slider = page.getByRole('slider')
        await expect.element(slider).toBeVisible()
        const icon = comparison.element.querySelector('svg')!
        const handle = icon.parentElement!
        const bounds = slider.element().getBoundingClientRect()
        for (const endpoint of [0, 100]) {
            value.value = endpoint
            await nextTick()
            await Promise.allSettled(handle.getAnimations().map(motion => motion.finished))
            const frame = handle.getBoundingClientRect()
            const glyph = icon.getBoundingClientRect()
            expect(frame.left).toBeGreaterThan(bounds.left)
            expect(frame.right).toBeLessThan(bounds.right)
            expect(frame.top).toBeGreaterThan(bounds.top)
            expect(frame.bottom).toBeLessThan(bounds.bottom)
            expect(glyph.width).toBeGreaterThan(0)
            expect(glyph.width).toBeLessThan(frame.width)
            expect(glyph.height).toBeLessThan(frame.height)
            expect(slider.element()).toHaveValue(String(endpoint))
        }
    } finally {
        comparison.unmount()
    }
})

function expectPosition(comparison: ReturnType<typeof mount>, value: number) {
    expect(page.getByRole('slider').element()).toHaveValue(String(value))
    const divider = comparison.element.querySelector<HTMLElement>('.bg-brutal-fg')!
    expect(divider.style.left).toBe(`${value}%`)
}

async function clickSliderEnd() {
    const slider = page.getByRole('slider')
    const { width, height } = slider.element().getBoundingClientRect()
    await userEvent.click(slider, { position: { x: width - 1, y: height / 2 } })
}

it('keeps the range and divider at the parent value when keyboard proposals are declined', async () => {
    const proposeValue = vi.fn()
    const comparison = mount(BeforeAfter, {
        props: { ...images, modelValue: 40, 'onUpdate:modelValue': proposeValue },
    })

    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        const slider = page.getByRole('slider')
        comparison.element.querySelector('input')!.focus()
        expect(slider.element()).toBe(document.activeElement)

        await userEvent.keyboard('{ArrowRight}')
        expect(proposeValue).toHaveBeenCalledExactlyOnceWith(41)
        expectPosition(comparison, 40)

        await userEvent.keyboard('{ArrowRight}')
        expect(proposeValue.mock.calls).toEqual([[41], [41]])
        expectPosition(comparison, 40)
    } finally {
        comparison.unmount()
    }
})

it.each([
    { response: 'accepts', resolveValue: (value: number) => value, first: 41, second: 42 },
    { response: 'normalizes', resolveValue: () => 60, first: 60, second: 60 },
])('shows the parent value when it $response keyboard proposals', async ({ resolveValue, first, second }) => {
    const model = ref(40)
    const proposeValue = vi.fn((value: number) => { model.value = resolveValue(value) })
    const comparison = mount({
        setup: () => () => h(BeforeAfter, { ...images, modelValue: model.value, 'onUpdate:modelValue': proposeValue }),
    })

    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        comparison.element.querySelector('input')!.focus()

        await userEvent.keyboard('{ArrowRight}')
        expect(proposeValue).toHaveBeenCalledExactlyOnceWith(41)
        expectPosition(comparison, first)

        await userEvent.keyboard('{ArrowRight}')
        expect(proposeValue).toHaveBeenLastCalledWith(first + 1)
        expectPosition(comparison, second)
    } finally {
        comparison.unmount()
    }
})

it('emits each accepted integer once while dragging across nearby pointer positions', async () => {
    const originalViewport = { width: window.innerWidth, height: window.innerHeight }
    await page.viewport(1024, 640)

    const model = ref(40.5)
    const proposeValue = vi.fn((value: number) => { model.value = value })
    const comparison = mount({
        setup: () => () => h(BeforeAfter, { ...images, modelValue: model.value, 'onUpdate:modelValue': proposeValue }),
    })

    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        const comparisonWidth = 806
        const root = comparison.element as HTMLElement
        root.style.width = `${comparisonWidth}px`
        const slider = page.getByRole('slider')
        const { width, height } = slider.element().getBoundingClientRect()
        const movePointer = (offset: number) => userEvent.hover(slider, {
            position: { x: width / 2 + offset, y: height / 2 },
        })

        await movePointer(0)
        await commands.pressPrimaryPointer()
        try {
            for (const offset of [1, 2, 3, 4, 5, 6]) await movePointer(offset)
        } finally {
            await commands.releasePrimaryPointer()
        }

        expect(proposeValue.mock.calls).toEqual([[50], [51]])
        expectPosition(comparison, 51)
    } finally {
        comparison.unmount()
        await page.viewport(originalViewport.width, originalViewport.height)
    }
})

it('restores the controlled position after a pointer proposal', async () => {
    const proposeValue = vi.fn()
    const comparison = mount(BeforeAfter, {
        props: { ...images, 'model-value': 40, defaultValue: 75, 'onUpdate:modelValue': proposeValue },
    })

    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        expectPosition(comparison, 40)
        await clickSliderEnd()
        expect(proposeValue).toHaveBeenCalledExactlyOnceWith(100)
        expectPosition(comparison, 40)
    } finally {
        comparison.unmount()
    }
})

it('preserves the exact percentage assigned by the parent after a declined pointer change', async () => {
    const comparison = mount(BeforeAfter, { props: { ...images, modelValue: 40.5 } })
    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        expectPosition(comparison, 40.5)
        await clickSliderEnd()
        expectPosition(comparison, 40.5)
    } finally {
        comparison.unmount()
    }
})

it('keeps local keyboard and pointer changes when using only a default value and listener', async () => {
    const proposeValue = vi.fn()
    const comparison = mount(BeforeAfter, {
        props: { ...images, 'default-value': 30, 'onUpdate:modelValue': proposeValue },
    })

    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        expectPosition(comparison, 30)
        comparison.element.querySelector('input')!.focus()
        await userEvent.keyboard('{ArrowRight}')
        expect(proposeValue).toHaveBeenCalledExactlyOnceWith(31)
        expectPosition(comparison, 31)

        await clickSliderEnd()
        expect(proposeValue.mock.calls).toEqual([[31], [100]])
        expectPosition(comparison, 100)
    } finally {
        comparison.unmount()
    }
})

it('uses physical horizontal coordinates for the range, divider and clip inside RTL', async () => {
    const comparison = mount({
        setup: () => () => h('div', { dir: 'rtl', style: { width: '306px' } }, h(BeforeAfter, images)),
    })
    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        const slider = page.getByRole('slider')
        const { width, height } = slider.element().getBoundingClientRect()
        const clickAt = (x: number) => userEvent.click(slider, { position: { x, y: height / 2 } })
        await clickAt(1)
        expectPosition(comparison, 0)
        await clickAt(width - 1)
        expectPosition(comparison, 100)

        await userEvent.hover(slider, { position: { x: width - 1, y: height / 2 } })
        await commands.pressPrimaryPointer()
        try {
            await userEvent.hover(slider, { position: { x: width / 4, y: height / 2 } })
        } finally {
            await commands.releasePrimaryPointer()
        }

        const value = (slider.element() as HTMLInputElement).valueAsNumber
        expect(value).toBeGreaterThan(20)
        expect(value).toBeLessThan(30)
        expectPosition(comparison, value)
        expect(comparison.element.querySelector<HTMLElement>('[style*="clip-path"]')!.style.clipPath)
            .toBe(`inset(0px ${100 - value}% 0px 0px)`)
        await userEvent.keyboard('{ArrowRight}')
        expectPosition(comparison, value + 1)
    } finally {
        comparison.unmount()
    }
})

it.each(['ltr', 'rtl'])('垂直对比在 %s 布局中保持自上而下的坐标和键盘顺序', async (dir) => {
    const src = imageSource(640, 360)
    const accepted = ref(40)
    const inputEvents = vi.fn()
    const changeEvents = vi.fn()
    const comparison = mount({
        setup: () => () => h('div', { dir, onInput: inputEvents, onChange: changeEvents }, [
            h(BeforeAfter, {
                before: src, after: src, orientation: 'vertical', modelValue: accepted.value,
                'onUpdate:modelValue': (next: number) => { accepted.value = next },
            }),
        ]),
    })

    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        const slider = page.getByRole('slider')
        const divider = comparison.element.querySelector<HTMLElement>('.bg-brutal-fg')!
        const expectValue = (value: number) => {
            expect(slider.element()).toHaveValue(String(value))
            expect(divider.style.top).toBe(String(value) + '%')
            expect(accepted.value).toBe(value)
        }
        await expect.element(slider).toHaveAttribute('aria-orientation', 'vertical')
        slider.element().focus()
        await userEvent.keyboard('{ArrowDown}')
        expectValue(41)
        expect(inputEvents).toHaveBeenCalledOnce()
        expect(changeEvents).toHaveBeenCalledOnce()
        await userEvent.keyboard('{ArrowUp}')
        expectValue(40)
        await userEvent.keyboard('{Home}')
        expectValue(0)
        await userEvent.keyboard('{End}')
        expectValue(100)
        await userEvent.keyboard('{PageDown}')
        expectValue(90)
        await userEvent.keyboard('{PageUp}')
        expectValue(100)
        const { width, height } = slider.element().getBoundingClientRect()
        await userEvent.click(slider, { position: { x: width / 2, y: 1 } })
        expectValue(0)
        await userEvent.click(slider, { position: { x: width / 2, y: height - 1 } })
        expectValue(100)
    } finally {
        comparison.unmount()
    }
})

it('垂直模式保留父级设定的小数位置，禁用时停止提交', async () => {
    const propose = vi.fn()
    const position = 40.5
    const disabled = ref(false)
    const comparison = mount({
        setup: () => () => h(BeforeAfter, {
            ...images, orientation: 'vertical', modelValue: position, disabled: disabled.value,
            'onUpdate:modelValue': propose,
        }),
    })
    try {
        await expect.element(page.getByRole('slider')).toBeVisible()
        const slider = page.getByRole('slider')
        slider.element().focus()
        await userEvent.keyboard('{ArrowDown}')
        expect(propose).toHaveBeenCalledExactlyOnceWith(42)
        await expect.element(slider).toHaveValue(String(position))
        disabled.value = true
        await expect.element(slider).toBeDisabled()
        slider.element().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
        expect(propose).toHaveBeenCalledOnce()
        await expect.element(slider).toHaveValue(String(position))
    } finally {
        comparison.unmount()
    }
})
