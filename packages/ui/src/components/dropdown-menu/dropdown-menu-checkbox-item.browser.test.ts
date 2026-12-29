import { describe, expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import DropdownMenuCheckboxItem from './DropdownMenuCheckboxItem.vue'
import DropdownMenuContent from './DropdownMenuContent.vue'
import '../../../dist/styles.css'

type CheckedState = boolean | 'indeterminate'

const triggerLabel = 'View options'
const itemLabel = 'Show status bar'

async function openMenu(checkboxProps: () => {
    disabled?: boolean
    modelValue?: CheckedState
    defaultChecked?: CheckedState
    'onUpdate:modelValue': (value: CheckedState) => void
}) {
    const wrapper = mount(defineComponent({
        setup: () => () => h(DropdownMenuRoot, () => [
            h(DropdownMenuTrigger, () => triggerLabel),
            h(DropdownMenuContent, () => h(DropdownMenuCheckboxItem, {
                ...checkboxProps(),
                onSelect: (event: Event) => event.preventDefault(),
            }, () => itemLabel)),
        ]),
    }))
    onTestFinished(() => wrapper.unmount())

    await userEvent.click(page.getByRole('button', { name: triggerLabel }))
    return page.getByRole('menuitemcheckbox', { name: itemLabel })
}

describe('DropdownMenuCheckboxItem', () => {
    it('reflects controlled values and emits the proposed value on activation', async () => {
        const checked = ref<CheckedState>(false)
        const updates: CheckedState[] = []
        let acceptUpdates = false
        const checkbox = await openMenu(() => ({
            modelValue: checked.value,
            'onUpdate:modelValue': value => {
                updates.push(value)
                if (acceptUpdates) checked.value = value
            },
        }))

        await expect.element(checkbox).toHaveAttribute('aria-checked', 'false')
        await userEvent.click(checkbox)
        expect(updates).toEqual([true])
        await expect.element(checkbox).toHaveAttribute('aria-checked', 'false')

        checked.value = 'indeterminate'
        acceptUpdates = true
        await expect.element(checkbox).toHaveAttribute('aria-checked', 'mixed')
        await userEvent.click(checkbox)
        expect(updates).toEqual([true, true])
        await expect.element(checkbox).toHaveAttribute('aria-checked', 'true')
    })

    it('禁用时保留混合状态并跳过键盘激活', async () => {
        const updates: CheckedState[] = []
        const checkbox = await openMenu(() => ({
            disabled: true,
            modelValue: 'indeterminate',
            'onUpdate:modelValue': value => updates.push(value),
        }))
        await expect.element(checkbox).toHaveAttribute('aria-disabled', 'true')
        await userEvent.keyboard('{ArrowDown}{Enter}')
        expect(updates).toEqual([])
        await expect.element(checkbox).toHaveAttribute('aria-checked', 'mixed')
    })

    it('starts from defaultChecked and applies updates internally', async () => {
        const updates: CheckedState[] = []
        const checkbox = await openMenu(() => ({
            defaultChecked: true,
            'onUpdate:modelValue': value => updates.push(value),
        }))

        await expect.element(checkbox).toHaveAttribute('aria-checked', 'true')
        await userEvent.click(checkbox)

        expect(updates).toEqual([false])
        await expect.element(checkbox).toHaveAttribute('aria-checked', 'false')

        await userEvent.click(checkbox)
        expect(updates).toEqual([false, true])
        await expect.element(checkbox).toHaveAttribute('aria-checked', 'true')
    })
})
