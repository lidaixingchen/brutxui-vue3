import { afterEach, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Transfer from './Transfer.vue'
import type { TransferDataItem } from './types'

const data: TransferDataItem[] = [
    { key: 'alpha', label: 'Alpha' },
    { key: 'beta', label: 'Beta' },
    { key: 'blocked', label: 'Blocked', disabled: true },
    { key: 'delta', label: 'Delta' },
    { key: 'echo', label: 'Echo' },
]
const initialValue = ['delta', 'echo']
const legacyCompositionKeyCode = 229
let fixture: ReturnType<typeof mount> | undefined

afterEach(() => fixture?.unmount())

function rowCheckbox(label: string) {
    return page.getByText(label, { exact: true }).element()
        .closest('[data-slot="transfer-item"]')!
        .querySelector<HTMLElement>('[role="checkbox"]')!
}

async function checkRow(label: string) {
    const checkbox = rowCheckbox(label)
    checkbox.focus()
    await userEvent.keyboard('{Space}')
    expect(checkbox).toBeChecked()
}

function mountForm() {
    const model = ref<TransferDataItem['key'][]>([...initialValue])
    const update = vi.fn((value: TransferDataItem['key'][]) => { model.value = value })
    const change = vi.fn()
    const submit = vi.fn((event: SubmitEvent) => {
        event.preventDefault()
        return { submitter: event.submitter, trusted: event.isTrusted, value: [...model.value] }
    })
    const readKeyEvent = (event: KeyboardEvent) => ({
        key: event.key,
        trusted: event.isTrusted,
        prevented: event.defaultPrevented,
    })
    const keydown = vi.fn(readKeyEvent)
    const keypress = vi.fn(readKeyEvent)
    fixture = mount({
        render: () => h('form', { onSubmit: submit, onKeydown: keydown, onKeypress: keypress }, [
            h('input', { name: 'title', 'aria-label': 'Title' }),
            h(Transfer, {
                data,
                filterable: true,
                modelValue: model.value,
                'onUpdate:modelValue': update,
                onChange: change,
            }),
            h('button', { type: 'submit' }, 'Save'),
        ]),
    })

    return {
        form: fixture.element as HTMLFormElement,
        model,
        update,
        change,
        submit,
        keydown,
        keypress,
        title: page.getByRole('textbox', { name: 'Title' }),
        leftSearch: page.getByRole('textbox').nth(1),
        rightSearch: page.getByRole('textbox').nth(2),
        moveRight: page.getByRole('button', { name: 'Move selected to right' }),
        moveLeft: page.getByRole('button', { name: 'Move selected to left' }),
        save: page.getByRole('button', { name: 'Save' }),
    }
}

it('两侧搜索框的原生回车保留查询和待转移勾选', async () => {
    const { model, update, change, submit, keydown, leftSearch, rightSearch, moveRight, moveLeft } = mountForm()
    const beta = page.getByText('Beta', { exact: true })

    await leftSearch.fill('Beta')
    await userEvent.keyboard('{Enter}')
    expect(keydown).toHaveLastReturnedWith({ key: 'Enter', trusted: true, prevented: true })
    await checkRow('Beta')
    const leftInput = leftSearch.element() as HTMLInputElement
    leftInput.focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(leftSearch).toHaveValue('Beta')

    await checkRow('Echo')
    await leftSearch.fill('Alpha')
    await expect.element(beta).not.toBeInTheDocument()
    await rightSearch.fill('Echo')
    await userEvent.keyboard('{Enter}')
    expect(keydown).toHaveLastReturnedWith({ key: 'Enter', trusted: true, prevented: true })
    await expect.element(rightSearch).toHaveValue('Echo')
    await expect.element(leftSearch).toHaveValue('Alpha')
    expect(model.value).toEqual(initialValue)
    expect(submit).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    expect(change).not.toHaveBeenCalled()
    await expect.element(moveRight).toBeEnabled()
    await expect.element(moveLeft).toBeEnabled()

    const rightButton = moveRight.element() as HTMLButtonElement
    rightButton.focus()
    await nextTick()
    await moveRight.click()
    const leftButton = moveLeft.element() as HTMLButtonElement
    leftButton.focus()
    await userEvent.keyboard('{Enter}')
    expect(update.mock.calls).toEqual([[['delta', 'echo', 'beta']], [['delta', 'beta']]])
    expect(change.mock.calls).toEqual([
        [['delta', 'echo', 'beta'], 'right', ['beta']],
        [['delta', 'beta'], 'left', ['echo']],
    ])
    expect(model.value).toEqual(['delta', 'beta'])
    expect(submit).not.toHaveBeenCalled()
})

it('普通输入回车和保存按钮使用原生提交，移动按钮保持独立', async () => {
    const { form, model, update, change, submit, title, moveRight, moveLeft, save } = mountForm()
    const saveButton = save.element() as HTMLButtonElement
    await expect.element(moveRight).toHaveAttribute('type', 'button')
    await expect.element(moveLeft).toHaveAttribute('type', 'button')
    await expect.element(moveRight).toBeDisabled()
    await expect.element(moveLeft).toBeDisabled()
    expect(rowCheckbox('Blocked')).toBeDisabled()

    await title.fill('Draft')
    await userEvent.keyboard('{Enter}')
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit).toHaveLastReturnedWith({ submitter: saveButton, trusted: true, value: initialValue })

    await checkRow('Alpha')
    await expect.element(moveRight).toBeEnabled()
    await userEvent.click(title)
    await userEvent.keyboard('{Enter}')
    expect(submit).toHaveBeenCalledTimes(2)
    expect(submit).toHaveLastReturnedWith({ submitter: saveButton, trusted: true, value: initialValue })

    await save.click()
    expect(submit).toHaveBeenCalledTimes(3)
    expect(submit).toHaveLastReturnedWith({ submitter: saveButton, trusted: true, value: initialValue })
    form.requestSubmit()
    expect(submit).toHaveBeenCalledTimes(4)
    expect(submit).toHaveLastReturnedWith({ submitter: null, trusted: true, value: initialValue })
    expect(model.value).toEqual(initialValue)
    expect(update).not.toHaveBeenCalled()
    expect(change).not.toHaveBeenCalled()
})

it.each(['left', 'right'] as const)('保留 %s 搜索框的组合输入，同时拦截浏览器后续的回车提交', async (side) => {
    const { form, model, update, change, submit, keydown, keypress, leftSearch, rightSearch } = mountForm()
    const { search, otherSearch, label } = side === 'left'
        ? { search: leftSearch, otherSearch: rightSearch, label: 'Alpha' }
        : { search: rightSearch, otherSearch: leftSearch, label: 'Echo' }
    const input = search.element() as HTMLInputElement
    const other = otherSearch.element() as HTMLInputElement
    const searchEnter = (target: HTMLInputElement, init: KeyboardEventInit & { keyCode?: number } = {}) =>
        target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init }))

    input.focus()
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    input.value = label
    input.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        data: label,
        inputType: 'insertCompositionText',
        isComposing: true,
    }))
    await nextTick()
    expect(form.querySelectorAll('[data-slot="transfer-item"]')).toHaveLength(data.length)
    expect(searchEnter(input)).toBe(true)
    expect(searchEnter(other)).toBe(false)
    await userEvent.keyboard('{Enter}')
    expect(submit).not.toHaveBeenCalled()
    expect(keydown).toHaveLastReturnedWith({ key: 'Enter', trusted: true, prevented: false })
    expect(keypress).toHaveLastReturnedWith({ key: 'Enter', trusted: true, prevented: true })
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: label }))
    await nextTick()
    const unfilteredLabel = side === 'left' ? 'Beta' : 'Delta'
    await expect.element(page.getByText(unfilteredLabel, { exact: true })).not.toBeInTheDocument()
    await expect.element(search).toHaveValue(label)

    expect(searchEnter(input, { isComposing: true })).toBe(true)
    expect(searchEnter(input, { keyCode: legacyCompositionKeyCode })).toBe(true)
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const) {
        expect(searchEnter(input, { [modifier]: true })).toBe(true)
        expect(input.dispatchEvent(new KeyboardEvent('keypress', {
            key: 'Enter', bubbles: true, cancelable: true, [modifier]: true,
        }))).toBe(true)
    }
    expect(searchEnter(input)).toBe(false)
    expect(keydown).toHaveLastReturnedWith({ key: 'Enter', trusted: false, prevented: true })

    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    input.dispatchEvent(new CompositionEvent('compositioncancel', { bubbles: true }))
    expect(searchEnter(input)).toBe(false)
    expect(model.value).toEqual(initialValue)
    expect(submit).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    expect(change).not.toHaveBeenCalled()
})
