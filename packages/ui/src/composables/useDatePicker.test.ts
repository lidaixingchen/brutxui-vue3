import { effectScope, nextTick, ref } from 'vue'
import { useDatePicker } from './useDatePicker'

describe('useDatePicker', () => {
    let scope: ReturnType<typeof effectScope>

    beforeEach(() => {
        scope = effectScope(true)
    })

    afterEach(() => {
        scope.stop()
    })

    function createDatePicker(options: Parameters<typeof useDatePicker>[0]) {
        return scope.run(() => useDatePicker(options))!
    }

    it('initializes with open=false', () => {
        const { open } = createDatePicker({ emit: () => {} })
        expect(open.value).toBe(false)
    })

    it('initializes displayValue from modelValue', () => {
        const date = new Date(2026, 5, 26)
        const { displayValue } = createDatePicker({
            modelValue: () => date,
            emit: () => {},
        })
        expect(displayValue.value).toEqual(date)
    })

    it('initializes displayValue as null when modelValue is null', () => {
        const { displayValue } = createDatePicker({
            modelValue: () => null,
            emit: () => {},
        })
        expect(displayValue.value).toBeNull()
    })

    it('formattedDisplay returns empty string when modelValue is null', () => {
        const { formattedDisplay } = createDatePicker({
            modelValue: () => null,
            emit: () => {},
        })
        expect(formattedDisplay.value).toBe('')
    })

    it('formattedDisplay formats date with default YYYY-MM-DD', () => {
        const { formattedDisplay } = createDatePicker({
            modelValue: () => new Date(2026, 0, 5),
            emit: () => {},
        })
        expect(formattedDisplay.value).toBe('2026-01-05')
    })

    it('formattedDisplay respects custom displayFormat', () => {
        const { formattedDisplay } = createDatePicker({
            modelValue: () => new Date(2026, 0, 5),
            displayFormat: () => 'YYYY/MM/DD',
            emit: () => {},
        })
        expect(formattedDisplay.value).toBe('2026/01/05')
    })

    it('setting open=true emits open event', async () => {
        const emitted: string[] = []
        const { open } = createDatePicker({
            emit: (event: string) => emitted.push(event),
        })
        open.value = true
        await nextTick()
        expect(emitted).toContain('open')
    })

    it('setting open=false emits close event', async () => {
        const emitted: string[] = []
        const { open } = createDatePicker({
            emit: (event: string) => emitted.push(event),
        })
        open.value = true
        await nextTick()
        open.value = false
        await nextTick()
        expect(emitted).toContain('close')
    })

    it('closing emits change when displayValue differs from modelValue', async () => {
        const emitted: Array<[string, unknown]> = []
        const modelValue = ref<Date | null>(new Date(2026, 0, 1))
        const { open, handlePanelUpdate } = createDatePicker({
            modelValue,
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        open.value = true
        await nextTick()
        // 面板打开后选择新值（真实交互路径）：displayValue 与 modelValue 产生差异
        handlePanelUpdate(new Date(2026, 5, 26))
        await nextTick()
        open.value = false
        await nextTick()
        const changeEvents = emitted.filter(([e]) => e === 'change')
        expect(changeEvents.length).toBe(1)
        expect(changeEvents[0][1]).toEqual(new Date(2026, 5, 26))
    })

    it('closing does not emit change when displayValue equals modelValue', async () => {
        const emitted: Array<[string, unknown]> = []
        const date = new Date(2026, 0, 1)
        const { open } = createDatePicker({
            modelValue: () => date,
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        open.value = true
        await nextTick()
        open.value = false
        await nextTick()
        const changeEvents = emitted.filter(([e]) => e === 'change')
        expect(changeEvents.length).toBe(0)
    })

    it('handlePanelUpdate updates displayValue and emits update:modelValue', () => {
        const emitted: Array<[string, unknown]> = []
        const { handlePanelUpdate, displayValue } = createDatePicker({
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        const date = new Date(2026, 5, 26)
        handlePanelUpdate(date)
        expect(displayValue.value).toEqual(date)
        expect(emitted).toContainEqual(['update:modelValue', date])
    })

    it('handlePanelConfirm updates value, emits update:modelValue and change, closes panel', () => {
        const emitted: Array<[string, unknown]> = []
        const { handlePanelConfirm, open, displayValue } = createDatePicker({
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        open.value = true
        const date = new Date(2026, 5, 26)
        handlePanelConfirm(date)
        expect(displayValue.value).toEqual(date)
        expect(open.value).toBe(false)
        expect(emitted).toContainEqual(['update:modelValue', date])
        expect(emitted).toContainEqual(['change', date])
    })

    it('emits one change when the parent closes a controlled panel after confirming', async () => {
        const openProp = ref(true)
        const modelValue = new Date(2026, 0, 1)
        const emit = vi.fn()
        const emitUpdateOpen = vi.fn()
        const { open, handlePanelConfirm } = createDatePicker({
            openProp,
            modelValue,
            emit,
            emitUpdateOpen,
        })

        const date = new Date(2026, 5, 26)
        handlePanelConfirm(date)
        await nextTick()
        expect(open.value).toBe(true)
        expect(emitUpdateOpen.mock.calls).toEqual([[false]])
        expect(emit.mock.calls).toEqual([['update:modelValue', date], ['change', date]])

        openProp.value = false
        await nextTick()
        expect(emit.mock.calls).toEqual([['update:modelValue', date], ['change', date], ['close']])
    })

    it('handlePanelClear clears value and emits update:modelValue null and change null', () => {
        const emitted: Array<[string, unknown]> = []
        const { handlePanelClear, displayValue } = createDatePicker({
            modelValue: () => new Date(2026, 0, 1),
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        handlePanelClear()
        expect(displayValue.value).toBeNull()
        expect(emitted).toContainEqual(['update:modelValue', null])
        expect(emitted).toContainEqual(['change', null])
    })

    it('panel clear followed by update(null) does not emit duplicate change on close', async () => {
        const emitted: Array<[string, unknown]> = []
        const modelValue = ref<Date | null>(new Date(2026, 0, 1))
        const { open, handlePanelClear, handlePanelUpdate } = createDatePicker({
            modelValue,
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        open.value = true
        await nextTick()
        // 模拟面板清除按钮：handleClear 依次 emit('clear')（→handlePanelClear）和
        // emit('update:modelValue', null)（→handlePanelUpdate）——后者不得中和抑制标志
        handlePanelClear()
        handlePanelUpdate(null)
        open.value = false
        await nextTick()
        const changeEvents = emitted.filter(([e]) => e === 'change')
        expect(changeEvents.length).toBe(1)
        expect(changeEvents[0][1]).toBeNull()
    })

    it('panel clear then picking a new date emits change-on-close', async () => {
        const emitted: Array<[string, unknown]> = []
        const modelValue = ref<Date | null>(new Date(2026, 0, 1))
        const { open, handlePanelClear, handlePanelUpdate } = createDatePicker({
            modelValue,
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        open.value = true
        await nextTick()
        handlePanelClear()
        handlePanelUpdate(null)
        // clear 之后用户选了新日期：抑制标志应被重置，关闭面板时正常 emit change-on-close
        const newDate = new Date(2026, 5, 26)
        handlePanelUpdate(newDate)
        open.value = false
        await nextTick()
        const changeEvents = emitted.filter(([e]) => e === 'change')
        expect(changeEvents.length).toBe(2)
        expect(changeEvents[0][1]).toBeNull()
        expect(changeEvents[1][1]).toEqual(newDate)
    })

    it('handleClearClick stops propagation and clears value', () => {
        const emitted: Array<[string, unknown]> = []
        const { handleClearClick, displayValue } = createDatePicker({
            modelValue: () => new Date(2026, 0, 1),
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })
        const event = new MouseEvent('click')
        vi.spyOn(event, 'stopPropagation')
        handleClearClick(event)
        expect(event.stopPropagation).toHaveBeenCalled()
        expect(displayValue.value).toBeNull()
        expect(emitted).toContainEqual(['update:modelValue', null])
    })

    it('handleTriggerKeydown prevents default when disabled', () => {
        const { handleTriggerKeydown, open } = createDatePicker({
            disabled: () => true,
            emit: () => {},
        })
        const event = new KeyboardEvent('keydown', { key: 'Enter' })
        vi.spyOn(event, 'preventDefault')
        handleTriggerKeydown(event)
        expect(event.preventDefault).toHaveBeenCalled()
        expect(open.value).toBe(false)
    })

    it('handleTriggerKeydown prevents default when readonly', () => {
        const { handleTriggerKeydown, open } = createDatePicker({
            readonly: () => true,
            emit: () => {},
        })
        const event = new KeyboardEvent('keydown', { key: 'Enter' })
        vi.spyOn(event, 'preventDefault')
        handleTriggerKeydown(event)
        expect(event.preventDefault).toHaveBeenCalled()
        expect(open.value).toBe(false)
    })

    it('handleTriggerKeydown is a no-op when enabled (keyboard activation handled by reka-ui)', () => {
        const { handleTriggerKeydown, open } = createDatePicker({
            emit: () => {},
        })
        const event = new KeyboardEvent('keydown', { key: 'Enter' })
        vi.spyOn(event, 'preventDefault')
        handleTriggerKeydown(event)
        expect(event.preventDefault).not.toHaveBeenCalled()
        expect(open.value).toBe(false)
    })

    it('handleTriggerKeydown does not intercept Tab in readonly mode (no focus trap)', () => {
        const { handleTriggerKeydown } = createDatePicker({
            readonly: () => true,
            emit: () => {},
        })
        const tabEvent = new KeyboardEvent('keydown', { key: 'Tab' })
        vi.spyOn(tabEvent, 'preventDefault')
        handleTriggerKeydown(tabEvent)
        expect(tabEvent.preventDefault).not.toHaveBeenCalled()
        // Enter/Space 仍被拦截
        const enterEvent = new KeyboardEvent('keydown', { key: 'Enter' })
        vi.spyOn(enterEvent, 'preventDefault')
        handleTriggerKeydown(enterEvent)
        expect(enterEvent.preventDefault).toHaveBeenCalled()
    })

    it('displayValue syncs when modelValue changes', async () => {
        const modelValue = ref<Date | null>(new Date(2026, 0, 1))
        const { displayValue } = createDatePicker({
            modelValue,
            emit: () => {},
        })
        modelValue.value = new Date(2026, 5, 26)
        await nextTick()
        expect(displayValue.value).toEqual(new Date(2026, 5, 26))
    })

    it('closes an open controlled panel when disabled becomes true', async () => {
        const disabled = ref(false)
        const openProp = ref(false)
        const openUpdates: boolean[] = []
        const { open } = createDatePicker({
            disabled,
            openProp,
            emitUpdateOpen: (value) => {
                openUpdates.push(value)
                openProp.value = value
            },
            emit: () => {},
        })

        openProp.value = true
        await nextTick()
        expect(open.value).toBe(true)

        disabled.value = true
        await nextTick()

        expect(open.value).toBe(false)
        expect(openUpdates).toContain(false)
    })

    it('ignores panel updates, confirmation, and clearing while disabled', () => {
        const modelValue = new Date(2026, 0, 1)
        const emitted: Array<[string, unknown]> = []
        const { displayValue, handlePanelUpdate, handlePanelConfirm, handlePanelClear, handleClearClick } = createDatePicker({
            disabled: () => true,
            modelValue: () => modelValue,
            emit: (event: string, ...args: unknown[]) => emitted.push([event, args[0]]),
        })

        handlePanelUpdate(new Date(2026, 5, 26))
        handlePanelConfirm(new Date(2026, 5, 26))
        handlePanelClear()
        handleClearClick(new MouseEvent('click'))

        expect(displayValue.value).toEqual(modelValue)
        expect(emitted.filter(([event]) => event === 'update:modelValue')).toEqual([])
        expect(emitted.filter(([event]) => event === 'change')).toEqual([])
    })

    it('closes on readonly, discards an unaccepted draft, and restores editing after unlocking', async () => {
        const readonly = ref(false)
        const modelValue = new Date(2026, 0, 1)
        const draft = new Date(2026, 0, 2)
        const emit = vi.fn()
        const picker = createDatePicker({ readonly, modelValue, emit })

        picker.open.value = true
        await nextTick()
        picker.handlePanelUpdate(draft)
        readonly.value = true
        picker.handlePanelUpdate(null)
        picker.handlePanelConfirm(draft)
        picker.handlePanelClear()
        picker.handleClearClick(new MouseEvent('click'))
        await nextTick()

        expect(picker.open.value).toBe(false)
        expect(picker.displayValue.value).toEqual(modelValue)
        expect(emit.mock.calls).toEqual([['open'], ['update:modelValue', draft], ['close']])

        readonly.value = false
        await nextTick()
        picker.open.value = true
        await nextTick()
        picker.handlePanelConfirm(draft)
        await nextTick()

        expect(emit.mock.calls.slice(3)).toEqual([
            ['open'], ['update:modelValue', draft], ['change', draft], ['close'],
        ])
    })

    it.each([false, undefined])('recovers when a controlled close request is followed by open=%s', async (settledOpen) => {
        const readonly = ref(false)
        const openProp = ref<boolean | undefined>(false)
        const emit = vi.fn()
        const emitUpdateOpen = vi.fn()
        const { open, handlePanelUpdate } = createDatePicker({ readonly, openProp, emit, emitUpdateOpen })

        openProp.value = true
        await nextTick()
        readonly.value = true
        await nextTick()
        expect(open.value).toBe(false)
        expect(emitUpdateOpen.mock.calls).toEqual([[false]])
        expect(emit.mock.calls).toEqual([['open'], ['close']])

        readonly.value = false
        await nextTick()
        handlePanelUpdate(new Date(2026, 0, 1))
        expect(open.value).toBe(false)
        expect(emit.mock.calls).toEqual([['open'], ['close']])

        openProp.value = settledOpen
        await nextTick()
        expect(open.value).toBe(false)
        expect(emit.mock.calls).toEqual([['open'], ['close']])

        open.value = true
        if (settledOpen === false) openProp.value = true
        await nextTick()
        expect(open.value).toBe(true)
        expect(emitUpdateOpen.mock.calls).toEqual([[false], [true]])
        expect(emit.mock.calls).toEqual([['open'], ['close'], ['open']])
    })

    it('requests closing an initially readonly controlled panel without announcing it as open', async () => {
        const emit = vi.fn()
        const emitUpdateOpen = vi.fn()
        const { open } = createDatePicker({ readonly: true, openProp: true, emit, emitUpdateOpen })
        await nextTick()

        expect(open.value).toBe(false)
        expect(emitUpdateOpen.mock.calls).toEqual([[false]])
        expect(emit).not.toHaveBeenCalled()
    })

    it('discards the draft when the parent closes and locks the panel in the same update', async () => {
        const readonly = ref(false)
        const openProp = ref(true)
        const modelValue = new Date(2026, 0, 1)
        const draft = new Date(2026, 0, 2)
        const emit = vi.fn()
        const emitUpdateOpen = vi.fn()
        const { displayValue, handlePanelUpdate } = createDatePicker({
            readonly, openProp, modelValue, emit, emitUpdateOpen,
        })

        handlePanelUpdate(draft)
        openProp.value = false
        readonly.value = true
        await nextTick()

        expect(displayValue.value).toEqual(modelValue)
        expect(emit.mock.calls).toEqual([['update:modelValue', draft], ['close']])
        expect(emitUpdateOpen).not.toHaveBeenCalled()
    })
})
