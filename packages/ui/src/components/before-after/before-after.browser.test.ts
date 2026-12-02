import { expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import BeforeAfter from './BeforeAfter.vue'

const images = { before: '/before.jpg', after: '/after.jpg' }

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
