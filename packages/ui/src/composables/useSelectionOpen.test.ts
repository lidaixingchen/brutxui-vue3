import { nextTick, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import { useSelectionOpen } from './useSelectionOpen'

it.each([false, undefined])('父级将 open 回写为 %s 后恢复对展开请求的响应', async (settled) => {
    const disabled = ref(false)
    const openProp = ref<boolean | undefined>(true)
    const emitUpdateOpen = vi.fn()
    const onCancel = vi.fn()
    const { open, panelBlocked } = useSelectionOpen({ disabled, openProp, emitUpdateOpen, onCancel })
    expect(open.value).toBe(true)
    disabled.value = true
    expect(open.value).toBe(false)
    await nextTick()
    disabled.value = false
    await nextTick()
    expect(panelBlocked.value).toBe(true)
    open.value = true
    open.value = false
    disabled.value = true
    await nextTick()
    expect(onCancel).toHaveBeenCalledOnce()
    expect(emitUpdateOpen.mock.calls).toEqual([[false]])

    openProp.value = settled
    disabled.value = false
    await nextTick()
    expect(open.value).toBe(false)
    expect(panelBlocked.value).toBe(false)
    open.value = true
    expect(emitUpdateOpen.mock.calls).toEqual([[false], [true]])
    expect(open.value).toBe(settled === undefined)
})

it('受控开关接管和释放时延续最近确认的状态', async () => {
    const openProp = ref<boolean>()
    const emitUpdateOpen = vi.fn()
    const { open } = useSelectionOpen({ defaultOpen: true, openProp, emitUpdateOpen })
    expect(open.value).toBe(true)
    openProp.value = false
    await nextTick()
    open.value = true
    expect(open.value).toBe(false)
    openProp.value = undefined
    await nextTick()
    expect(open.value).toBe(false)
    expect(emitUpdateOpen.mock.calls).toEqual([[true]])
})

it('禁用期间收到展开请求时只请求一次关闭', async () => {
    const openProp = ref(false)
    const emitUpdateOpen = vi.fn()
    const { open } = useSelectionOpen({ disabled: true, openProp, emitUpdateOpen })
    open.value = true
    expect(emitUpdateOpen).not.toHaveBeenCalled()
    openProp.value = true
    await nextTick()
    expect(open.value).toBe(false)
    expect(emitUpdateOpen.mock.calls).toEqual([[false]])
})
