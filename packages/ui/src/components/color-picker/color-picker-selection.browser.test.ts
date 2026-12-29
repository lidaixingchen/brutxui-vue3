import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { useColorHistory } from '@/composables/useColorHistory'
import '../../../dist/styles.css'
import ColorPicker from './ColorPicker.vue'
import ColorPickerPanel from './ColorPickerPanel.vue'

const HISTORY_KEY = 'color-picker-selection-browser'
const SECOND_HISTORY_KEY = 'color-picker-selection-secondary-browser'
const PREVIEW_COLOR = '#123456'
const PRESET_COLOR = '#00ff00'
const ORIGINAL_HISTORY = ['#0056ff', '#0057ff']
const historySelection = page.getByRole('group', { name: '历史记录' })
const trigger = page.getByRole('combobox')
const input = page.getByRole('textbox')
let wrapper: ReturnType<typeof mount> | undefined

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    localStorage.removeItem(HISTORY_KEY)
    localStorage.removeItem(SECOND_HISTORY_KEY)
})

function readHistory(key = HISTORY_KEY) {
    return JSON.parse(localStorage.getItem(key) ?? '[]')
}

function mountPicker(props: Record<string, unknown> = {}, echo = true) {
    const model = ref<string | null>('#ff0000')
    const update = vi.fn((value: string | null) => {
        if (echo) model.value = value
    })
    const change = vi.fn()
    localStorage.setItem(HISTORY_KEY, JSON.stringify(ORIGINAL_HISTORY))
    wrapper = mount({ render: () => h(ColorPicker, {
        modelValue: model.value,
        historyStorageKey: HISTORY_KEY,
        presets: [PRESET_COLOR],
        clearable: true,
        'onUpdate:modelValue': update,
        onChange: change,
        ...props,
    }) })
    return { model, update, change }
}

async function previewInput() {
    await trigger.click()
    await input.fill(PREVIEW_COLOR)
}

describe('ColorPicker final selection', () => {
    it.each(['#000000', '#ffffff', '#ff0000'])('色盘边角的 %s 定位圆点完整可见', async modelValue => {
        wrapper = mount(ColorPickerPanel, {
            props: { modelValue, showPresets: false, showHistory: false },
        })
        const pad = page.getByRole('slider', { name: '饱和度' }).element()
        const marker = pad.lastElementChild!
        const ratio = await new Promise<number>(resolve => {
            const observer = new IntersectionObserver(([entry]) => {
                observer.disconnect()
                resolve(entry!.intersectionRatio)
            })
            observer.observe(marker)
        })
        expect(ratio).toBeCloseTo(1)
        const style = getComputedStyle(marker)
        expect(style.outlineStyle).toBe('solid')
        expect(style.outlineColor).not.toBe(style.borderColor)
    })

    it('低高度面板中可以依次聚焦色盘、滑块、预设色和确认操作', async () => {
        const confirm = vi.fn()
        wrapper = mount({
            render: () => h('div', {
                style: { width: '14rem', '--reka-popover-content-available-height': '7rem' },
            }, [
                h(ColorPickerPanel, {
                    modelValue: PREVIEW_COLOR,
                    presets: [PRESET_COLOR],
                    showAlpha: true,
                    showHistory: false,
                    clearable: true,
                    onConfirm: confirm,
                }),
            ]),
        })
        await document.fonts.ready
        const panel = page.getByRole('dialog').element()
        const controls = panel.querySelectorAll<HTMLElement>('[role="slider"], button, input')
        const first = controls[0]!
        first.focus()
        const bounds = panel.getBoundingClientRect()
        expect(controls).toHaveLength(7)
        expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight)
        for (const control of controls) {
            if (control !== first) await userEvent.tab()
            expect(document.activeElement).toBe(control)
            const rect = control.getBoundingClientRect()
            expect(rect.top).toBeGreaterThanOrEqual(bounds.top + panel.clientTop)
            expect(rect.bottom).toBeLessThanOrEqual(bounds.top + panel.clientTop + panel.clientHeight)
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
            expect(control.contains(hit)).toBe(true)
        }
        await userEvent.keyboard('{Enter}')
        expect(confirm).toHaveBeenCalledOnce()
    })

    it('取色面板跟随外部名称、关联标签和显式名称切换', async () => {
        const id = 'accent-picker'
        const source = ref<'reference' | 'native' | 'explicit'>('reference')
        const label = ref('强调色')
        wrapper = mount({ render: () => h('div', [
            h('label', { for: id }, label.value),
            h('span', { id: 'brand' }, '品牌色'),
            h(ColorPicker, {
                id, modelValue: PREVIEW_COLOR,
                'aria-labelledby': source.value === 'reference' ? 'brand' : undefined,
                ariaLabel: source.value === 'native' ? undefined : '页面配色',
            }),
        ]) })
        await trigger.click()
        const dialog = page.getByRole('dialog')
        await expect.element(dialog).toBeVisible()
        await expect.element(dialog).toHaveAccessibleName('品牌色')
        source.value = 'native'
        await expect.element(dialog).toHaveAccessibleName(label.value)
        label.value = '标题强调色'
        await expect.element(dialog).toHaveAccessibleName(label.value)
        source.value = 'explicit'
        await expect.element(dialog).toHaveAccessibleName('页面配色')
        await expect.element(input).toHaveAccessibleName('HEX')
    })

    it('opens a single named dialog controlled by the trigger', async () => {
        const name = '主题颜色'
        mountPicker({ ariaLabel: name })

        await trigger.click()

        const dialog = page.getByRole('dialog', { name })
        await expect.element(dialog).toBeVisible()
        expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
        const panel = input.element().closest('[role="presentation"]')
        expect(panel).not.toBeNull()
        expect(panel?.hasAttribute('aria-label')).toBe(false)
        const id = trigger.element().getAttribute('aria-controls')
        expect(id).toBeTruthy()
        expect(document.getElementById(id!)).toBe(dialog.element())
        expect(dialog.element().contains(input.element())).toBe(true)

        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await expect.element(dialog).not.toBeInTheDocument()
        await trigger.click()
        await expect.element(dialog).toHaveAttribute('id', id!)
    })

    it('keeps the localized dialog name when the panel is used directly', async () => {
        wrapper = mount(ColorPickerPanel, { props: { showHistory: false } })
        const dialog = page.getByRole('dialog', { name: '选择颜色' })
        await expect.element(dialog).toBeVisible()
        expect(dialog.element()).toBe(wrapper.element)
    })

    it('keeps a typed value live and commits only the clicked preset', async () => {
        const { model, update, change } = mountPicker()
        await previewInput()
        await page.getByRole('button', { name: PRESET_COLOR, exact: true }).click()

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(update.mock.calls).toEqual([[PREVIEW_COLOR], [PRESET_COLOR]])
        expect(change.mock.calls).toEqual([[PRESET_COLOR]])
        expect(model.value).toBe(PRESET_COLOR)
        expect(readHistory()).toEqual([PRESET_COLOR, ...ORIGINAL_HISTORY])
    })

    it('keeps the panel open on Tab and commits the history swatch activated by Enter', async () => {
        const { update, change } = mountPicker()
        await previewInput()
        await userEvent.keyboard('{Tab}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
        expect(change).not.toHaveBeenCalled()
        const selected = ORIGINAL_HISTORY[1]
        const swatch = page.getByRole('button', { name: selected, exact: true }).element() as HTMLButtonElement
        swatch.focus()
        await userEvent.keyboard('{Enter}')

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(update.mock.calls).toEqual([[PREVIEW_COLOR], [selected]])
        expect(change.mock.calls).toEqual([[selected]])
        expect(readHistory()).toEqual([selected, ORIGINAL_HISTORY[0]])
    })

    it.each([
        { echo: true, expectedDisplay: PREVIEW_COLOR },
        { echo: false, expectedDisplay: '#ff0000' },
    ])('cancels without committing after an input update (parent echo: $echo)', async ({ echo, expectedDisplay }) => {
        const { update, change } = mountPicker({}, echo)
        await previewInput()
        await userEvent.keyboard('{Escape}')

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await expect.element(trigger).toHaveTextContent(expectedDisplay)
        expect(update.mock.calls).toEqual([[PREVIEW_COLOR]])
        expect(change).not.toHaveBeenCalled()
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)
    })

    it.each([
        { action: 'clear', expected: null },
        { action: 'confirm', expected: PREVIEW_COLOR },
        { action: 'enter', expected: PREVIEW_COLOR },
    ])('submits once with $action while editing', async ({ action, expected }) => {
        const { update, change } = mountPicker()
        await previewInput()
        if (action === 'enter') await userEvent.keyboard('{Enter}')
        else await page.getByText(action === 'clear' ? '清除' : '确认', { exact: true }).click()

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(update.mock.calls).toEqual(expected === null ? [[PREVIEW_COLOR], [null]] : [[PREVIEW_COLOR]])
        expect(change.mock.calls).toEqual([[expected]])
        expect(readHistory()).toEqual(expected === null ? ORIGINAL_HISTORY : [expected, ...ORIGINAL_HISTORY])
    })

    it('round-trips a translucent RGB selection through confirmation and history', async () => {
        const { change } = mountPicker({ modelValue: '#0081ff80', format: 'rgb', showAlpha: true })
        const formatted = `rgba(0, 129, 255, ${128 / 255})`
        await trigger.click()
        await expect.element(input).toHaveValue(formatted)
        await page.getByText('确认', { exact: true }).click()

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(change.mock.calls).toEqual([[formatted]])
        expect(readHistory()).toEqual(['#0081ff80', ...ORIGINAL_HISTORY])
    })

    it.each(['right', 'middle'] as const)('preserves the open panel after a %s click on the hue slider', async button => {
        const { model, update, change } = mountPicker()
        await trigger.click()
        const hue = page.getByRole('slider', { name: '色相' })
        const width = hue.element().getBoundingClientRect().width
        await hue.click({ button, position: { x: width * 0.8, y: 1 } })

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
        expect(model.value).toBe('#ff0000')
        expect(update).not.toHaveBeenCalled()
        expect(change).not.toHaveBeenCalled()
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)
    })

    it('confirms a primary drag when the last mouse button released is the middle button', async () => {
        const { model, update, change } = mountPicker()
        await trigger.click()
        const hue = page.getByRole('slider', { name: '色相' }).element()
        const bounds = hue.getBoundingClientRect()
        const pointer = {
            bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
            clientY: bounds.top + bounds.height / 2,
        }
        const dispatch = (type: string, button: number, buttons: number, ratio: number) => {
            hue.dispatchEvent(new PointerEvent(type, { ...pointer, button, buttons, clientX: bounds.left + bounds.width * ratio }))
        }

        const PRIMARY_BUTTON = 0
        const MIDDLE_BUTTON = 1
        const PRIMARY_BUTTON_MASK = 1
        const MIDDLE_BUTTON_MASK = 4
        dispatch('pointerdown', PRIMARY_BUTTON, PRIMARY_BUTTON_MASK, 0.25)
        dispatch('pointermove', MIDDLE_BUTTON, PRIMARY_BUTTON_MASK | MIDDLE_BUTTON_MASK, 0.25)
        dispatch('pointermove', -1, PRIMARY_BUTTON_MASK | MIDDLE_BUTTON_MASK, 0.5)
        dispatch('pointermove', PRIMARY_BUTTON, MIDDLE_BUTTON_MASK, 0.5)
        expect(change).not.toHaveBeenCalled()
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)
        const selected = model.value
        expect(selected).toBe('#00ffff')

        dispatch('pointerup', MIDDLE_BUTTON, 0, 0.5)
        expect(change.mock.calls).toEqual([[selected]])
        expect(update.mock.calls).toEqual([['#80ff00'], [selected]])
        expect(readHistory()).toEqual([selected, ...ORIGINAL_HISTORY])
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    it.each(['输入框', '确认按钮', '滑块'])('在%s确认时保留尚未完成的色值，修正后只提交一次', async target => {
        const { change } = mountPicker()
        await previewInput()
        const unfinished = '#abcde'
        await input.fill(unfinished)
        if (target === '确认按钮') {
            await page.getByRole('button', { name: '确认' }).click()
        } else {
            if (target === '滑块') (page.getByRole('slider', { name: '色相' }).element() as HTMLElement).focus()
            await userEvent.keyboard('{Enter}')
        }

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
        await expect.element(input).toHaveValue(unfinished)
        await expect.element(input).toHaveFocus()
        await expect.element(input).toHaveAttribute('aria-invalid', 'true')
        const message = document.getElementById(input.element().getAttribute('aria-describedby')!)
        expect(message?.textContent).toContain('HEX')
        expect(change).not.toHaveBeenCalled()
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)

        await input.fill(PRESET_COLOR)
        await expect.element(input).not.toHaveAttribute('aria-describedby')
        await userEvent.keyboard('{Enter}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(change.mock.calls).toEqual([[PRESET_COLOR]])
        expect(readHistory()).toEqual([PRESET_COLOR, ...ORIGINAL_HISTORY])
    })

    it('低高度面板确认无效输入时让文本和提示一起滚入视野', async () => {
        wrapper = mount(ColorPickerPanel, {
            props: { modelValue: PREVIEW_COLOR, style: { '--reka-popover-content-available-height': '10rem' } },
        })
        const panel = page.getByRole('dialog').element()
        expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight)
        await input.fill('#12345')
        await expect.element(input).not.toHaveAttribute('aria-describedby')
        await userEvent.keyboard('{Enter}')
        const hint = page.getByRole('alert')
        await expect.element(hint).toHaveTextContent('HEX')
        const visible = panel.getBoundingClientRect()
        for (const element of [input.element(), hint.element()]) {
            const bounds = element.getBoundingClientRect()
            expect(bounds.top).toBeGreaterThanOrEqual(visible.top)
            expect(bounds.bottom).toBeLessThanOrEqual(visible.bottom)
        }
    })

    it('独立面板支持用相同的预设色覆盖未完成的输入', async () => {
        const confirm = vi.fn()
        wrapper = mount(ColorPickerPanel, {
            props: { modelValue: PRESET_COLOR, presets: [PRESET_COLOR], showHistory: false, onConfirm: confirm },
        })
        await input.fill('#12')
        await page.getByRole('button', { name: PRESET_COLOR, exact: true }).click()
        await expect.element(input).toHaveValue(PRESET_COLOR)
        await expect.element(input).toHaveAttribute('aria-invalid', 'false')
        expect(confirm.mock.calls).toEqual([[PRESET_COLOR]])
    })

    it('组字、外层已处理的按键和组合快捷键保留原有预览与历史', async () => {
        const { update, change } = mountPicker({ showAlpha: true })
        const shortcuts = [
            { isComposing: true },
            { ctrlKey: true },
            { metaKey: true },
            { altKey: true },
            { shiftKey: true },
            { canceled: true },
        ]
        function send(element: Element, key: string) {
            for (const mode of shortcuts) {
                if (mode.shiftKey && key.startsWith('Arrow')) continue
                const event = new KeyboardEvent('keydown', { key, ...mode, bubbles: true, cancelable: true })
                if (mode.canceled) event.preventDefault()
                element.dispatchEvent(event)
                expect(event.defaultPrevented).toBe(Boolean(mode.canceled))
            }
        }
        send(trigger.element(), 'Enter')
        send(trigger.element(), ' ')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await previewInput()
        send(input.element(), 'Enter')
        for (const slider of page.getByRole('slider').elements()) {
            send(slider, 'Enter')
            send(slider, 'ArrowLeft')
            send(slider, 'ArrowUp')
            send(slider, 'End')
        }
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
        expect(update).toHaveBeenCalledTimes(1)
        expect(change).not.toHaveBeenCalled()
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)
    })

    it('色盘和滑块支持首尾、上下与加速调整，仅在回车时确认', async () => {
        const { change } = mountPicker({ showAlpha: true })
        await trigger.click()
        const pad = page.getByRole('slider', { name: '饱和度' })
        const hue = page.getByRole('slider', { name: '色相' })
        const alpha = page.getByRole('slider', { name: '透明度' })
        for (const slider of [pad, hue, alpha]) {
            const node = slider.element() as HTMLElement
            node.focus()
            await userEvent.keyboard('{Home}')
            await expect.element(slider).toHaveAttribute('aria-valuenow', '0')
            await userEvent.keyboard('{End}')
            await expect.element(slider).toHaveAttribute('aria-valuenow', node.getAttribute('aria-valuemax')!)
            await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}{ArrowUp}')
        }
        await expect.element(pad).toHaveAttribute('aria-valuetext', '饱和度 100%, 亮度 91%')
        await expect.element(hue).toHaveAttribute('aria-valuenow', '346')
        await expect.element(alpha).toHaveAttribute('aria-valuenow', '91')
        expect(change).not.toHaveBeenCalled()
        await userEvent.keyboard('{Enter}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(change).toHaveBeenCalledTimes(1)
        expect(readHistory()).toEqual([change.mock.calls[0]![0], ...ORIGINAL_HISTORY])
    })

    it('commits keyboard slider changes when the text input is hidden', async () => {
        const { update, change } = mountPicker({ showInput: false, clearable: false })
        await trigger.click()
        const hue = page.getByRole('slider', { name: '色相' }).element() as HTMLElement
        hue.focus()
        await userEvent.keyboard('{ArrowRight}{Enter}')

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(update.mock.calls).toEqual([['#ff0400']])
        expect(change.mock.calls).toEqual([['#ff0400']])
        expect(readHistory()).toEqual(['#ff0400', ...ORIGINAL_HISTORY])
    })

    it('retains an uncontrolled commit across open and cancel', async () => {
        const { update, change } = mountPicker({ modelValue: undefined })
        await trigger.click()
        await page.getByRole('button', { name: PRESET_COLOR, exact: true }).click()
        await expect.element(trigger).toHaveTextContent(PRESET_COLOR)
        await previewInput()
        await userEvent.keyboard('{Escape}')

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await expect.element(trigger).toHaveTextContent(PRESET_COLOR)
        expect(update.mock.calls).toEqual([[PRESET_COLOR], [PREVIEW_COLOR]])
        expect(change.mock.calls).toEqual([[PRESET_COLOR]])
    })

    it('retains stored history when the root disables history', async () => {
        const { change } = mountPicker({ showHistory: false })
        await trigger.click()
        await page.getByRole('button', { name: PRESET_COLOR, exact: true }).click()

        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        expect(change.mock.calls).toEqual([[PRESET_COLOR]])
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)
    })

    it('requests the value on each standalone selection when the parent does not echo', async () => {
        const update = vi.fn()
        const confirm = vi.fn()
        wrapper = mount(ColorPickerPanel, {
            props: {
                modelValue: '#ff0000',
                presets: [PRESET_COLOR],
                showHistory: false,
                'onUpdate:modelValue': update,
                onConfirm: confirm,
            },
        })
        const swatch = page.getByRole('button', { name: PRESET_COLOR, exact: true })
        await swatch.click()
        await swatch.click()

        expect(update.mock.calls).toEqual([[PRESET_COLOR], [PRESET_COLOR]])
        expect(confirm.mock.calls).toEqual([[PRESET_COLOR], [PRESET_COLOR]])
    })

    it.each([false, true])('uses the effective swatch identity and color (showAlpha: %s)', async (showAlpha) => {
        const opaque = '#ff0000'
        const translucent = '#ff000080'
        const expected = showAlpha ? translucent : opaque
        const confirm = vi.fn()
        localStorage.setItem(HISTORY_KEY, JSON.stringify([opaque, translucent]))
        wrapper = mount(ColorPickerPanel, {
            props: {
                presets: [opaque, translucent],
                showAlpha,
                historyStorageKey: HISTORY_KEY,
                onConfirm: confirm,
            },
        })
        const presets = page.getByRole('group', { name: '预设颜色' })
        const opaquePreset = presets.getByRole('button', { name: opaque, exact: true })
        const translucentPreset = presets.getByRole('button', { name: translucent, exact: true })

        await translucentPreset.click()
        await expect.element(opaquePreset).toHaveAttribute('aria-pressed', String(!showAlpha))
        await expect.element(translucentPreset).toHaveAttribute('aria-pressed', 'true')
        const sameBackground = getComputedStyle(opaquePreset.element()).backgroundColor
            === getComputedStyle(translucentPreset.element()).backgroundColor
        expect(sameBackground).toBe(!showAlpha)
        await expect.element(historySelection.getByRole('button', { name: expected, exact: true })).toHaveAttribute('aria-pressed', 'true')
        const translucentHistory = historySelection.getByRole('button', { name: translucent, exact: true })
        if (!showAlpha) await expect.element(translucentHistory).not.toBeInTheDocument()
        expect(confirm.mock.calls).toEqual([[expected]])
    })

    it('synchronizes confirmations and clears between mounted panels with different history limits', async () => {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(ORIGINAL_HISTORY))
        const panels = [
            { label: '第一面板', props: { presets: [PRESET_COLOR], historyMax: 1 } },
            { label: '第二面板', props: { presets: [PREVIEW_COLOR] } },
        ]
        wrapper = mount({
            render: () => h('main', panels.map(({ label, props }) => h('section', { 'aria-label': label }, [
                h(ColorPickerPanel, { ...props, historyStorageKey: HISTORY_KEY }),
            ]))),
        })
        const first = page.getByRole('region', { name: '第一面板' })
        const second = page.getByRole('region', { name: '第二面板' })
        const firstHistory = first.getByRole('group', { name: '历史记录' })
        const secondHistory = second.getByRole('group', { name: '历史记录' })
        const originalInFirst = firstHistory.getByRole('button', { name: ORIGINAL_HISTORY[0], exact: true })
        const originalInSecond = secondHistory.getByRole('button', { name: ORIGINAL_HISTORY[0], exact: true })

        await expect.element(originalInFirst).toBeVisible()
        await expect.element(originalInSecond).toBeVisible()
        await first.getByRole('group', { name: '预设颜色' }).getByRole('button', { name: PRESET_COLOR }).click()
        await expect.element(originalInFirst).not.toBeInTheDocument()
        await expect.element(originalInSecond).toBeVisible()
        await expect.element(secondHistory.getByRole('button', { name: PRESET_COLOR })).toBeVisible()
        expect(readHistory()).toEqual([PRESET_COLOR, ...ORIGINAL_HISTORY])

        await first.getByRole('button', { name: '清空历史' }).click()
        await expect.element(firstHistory).not.toBeInTheDocument()
        await expect.element(secondHistory).not.toBeInTheDocument()
        expect(readHistory()).toEqual([])

        const nextPreset = second.getByRole('group', { name: '预设颜色' }).getByRole('button', { name: PREVIEW_COLOR })
        await nextPreset.click()
        await nextPreset.click()
        await expect.element(firstHistory.getByRole('button', { name: PREVIEW_COLOR })).toBeVisible()
        await expect.element(originalInSecond).not.toBeInTheDocument()
        expect(readHistory()).toEqual([PREVIEW_COLOR])

        useColorHistory({ storageKey: HISTORY_KEY }).clearHistory()
        await expect.element(firstHistory).not.toBeInTheDocument()
        await expect.element(secondHistory).not.toBeInTheDocument()
        expect(readHistory()).toEqual([])
    })

    it('reacts to an independently mounted panel history key, limit and visibility', async () => {
        const key = ref(HISTORY_KEY)
        const limit = ref(2)
        const enabled = ref(true)
        const secondHistory = ['#00aaff', '#00aaff80']
        localStorage.setItem(HISTORY_KEY, JSON.stringify(ORIGINAL_HISTORY))
        localStorage.setItem(SECOND_HISTORY_KEY, JSON.stringify(secondHistory))
        wrapper = mount({ render: () => h(ColorPickerPanel, {
            modelValue: '#ff0000',
            presets: ['#F00', '#ff0000', PRESET_COLOR],
            historyStorageKey: key.value,
            historyMax: limit.value,
            showHistory: enabled.value,
        }) })
        for (const color of ['#F00', '#ff0000']) {
            await expect.element(page.getByRole('button', { name: color, exact: true })).toHaveAttribute('aria-pressed', 'true')
        }
        await expect.element(historySelection.getByRole('button', { name: ORIGINAL_HISTORY[0], exact: true })).toBeVisible()

        key.value = SECOND_HISTORY_KEY
        limit.value = 1
        await expect.element(historySelection.getByRole('button', { name: secondHistory[0], exact: true })).toBeVisible()
        await expect.element(historySelection.getByRole('button', { name: secondHistory[1], exact: true })).not.toBeInTheDocument()
        await expect.element(historySelection.getByRole('button', { name: ORIGINAL_HISTORY[0], exact: true })).not.toBeInTheDocument()

        enabled.value = false
        await expect.element(historySelection).not.toBeInTheDocument()
        await page.getByRole('button', { name: PRESET_COLOR, exact: true }).click()
        expect(readHistory(SECOND_HISTORY_KEY)).toEqual(secondHistory)

        enabled.value = true
        await expect.element(historySelection.getByRole('button', { name: secondHistory[0], exact: true })).toBeVisible()
        await page.getByRole('button', { name: '#F00', exact: true }).click()
        expect(readHistory(SECOND_HISTORY_KEY)).toEqual(['#ff0000'])
        expect(readHistory()).toEqual(ORIGINAL_HISTORY)
    })
})
