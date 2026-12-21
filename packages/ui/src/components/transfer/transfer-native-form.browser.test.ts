import { afterEach, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { zhCN } from '@/locales/zh-CN'
import Transfer from './Transfer.vue'
import type { TransferDataItem } from './types'
import '../../../dist/styles.css'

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
    return page.getByRole('checkbox', { name: label, exact: true }).element() as HTMLElement
}

async function checkRow(label: string) {
    const checkbox = rowCheckbox(label)
    checkbox.focus()
    await userEvent.keyboard('{Space}')
    expect(checkbox).toBeChecked()
}

function mountForm(acceptChanges = true) {
    const model = ref<TransferDataItem['key'][]>([...initialValue])
    const locale = ref(en)
    const update = vi.fn((value: TransferDataItem['key'][]) => { if (acceptChanges) model.value = value })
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
        setup() {
            provideLocale(locale)
        },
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
        locale,
        update,
        change,
        submit,
        keydown,
        keypress,
        title: page.getByRole('textbox', { name: 'Title' }),
        leftSearch: page.getByRole('textbox').nth(1),
        rightSearch: page.getByRole('textbox').nth(2),
        moveRight: page.getByRole('button', { name: 'Move to target list' }),
        moveLeft: page.getByRole('button', { name: 'Move back to source list' }),
        save: page.getByRole('button', { name: 'Save' }),
    }
}

it('转移箭头跟随面板排列，搜索名称跟随面板标题', async () => {
    const wideWidth = 800
    const compactWidth = 320
    const titles = ['候选任务', '已选任务']
    fixture = mount(Transfer, { props: { data, modelValue: initialValue, titles, filterable: true } })
    const root = fixture.element as HTMLElement
    root.style.width = `${wideWidth}px`
    root.style.maxWidth = 'none'
    const arrows = () => [...root.querySelectorAll('button[aria-label] svg.lucide-chevron-right, button[aria-label] svg.lucide-chevron-left')]
        .map(arrow => getComputedStyle(arrow).rotate)
    root.dir = 'rtl'
    await expect.poll(arrows).toEqual(['180deg', '180deg'])
    await expect.element(page.getByRole('textbox', { name: '搜索候选任务' })).toBeInTheDocument()
    await expect.element(page.getByRole('textbox', { name: '搜索已选任务' })).toBeInTheDocument()
    root.style.width = `${compactWidth}px`
    await expect.poll(arrows).toEqual(['90deg', '90deg'])
    root.dir = 'ltr'
    root.style.width = `${wideWidth}px`
    await expect.poll(arrows).toEqual(['0deg', '0deg'])
})

it('搜索框名称随语言同步', async () => {
    const { locale, leftSearch, rightSearch } = mountForm()
    await expect.element(leftSearch).toHaveAccessibleName('Search in Source')
    await expect.element(rightSearch).toHaveAccessibleName('Search in Target')
    locale.value = zhCN
    await expect.element(leftSearch).toHaveAccessibleName('搜索源列表')
    await expect.element(rightSearch).toHaveAccessibleName('搜索目标列表')
})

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

it('用项目和范围名称完成连续键盘移动，播报实际转移数量', async () => {
    const { model, locale, moveRight, moveLeft } = mountForm()
    const status = page.getByRole('status')
    await expect.element(page.getByRole('checkbox', { name: 'Select all visible items in Source' })).not.toBeChecked()
    await expect.element(page.getByRole('checkbox', { name: 'Select all visible items in Target' })).not.toBeChecked()
    await checkRow('Alpha')
    await expect.element(page.getByRole('checkbox', { name: 'Select all visible items in Source' })).toHaveAttribute('aria-checked', 'mixed')
    const targetButton = moveRight.element() as HTMLElement
    targetButton.focus()
    await userEvent.keyboard('{Enter}')
    expect(model.value).toEqual([...initialValue, 'alpha'])
    expect(document.activeElement).toBe(rowCheckbox('Beta'))
    await expect.element(status).toHaveTextContent('Items moved to Target: 1')

    await userEvent.keyboard('{Space}')
    targetButton.focus()
    await userEvent.keyboard('{Enter}')
    expect(model.value).toEqual([...initialValue, 'alpha', 'beta'])
    expect(document.activeElement).toBe(rowCheckbox('Beta'))
    await expect.element(status).toHaveTextContent('Items moved to Target: 1')

    await userEvent.keyboard('{Space}')
    const sourceButton = moveLeft.element() as HTMLElement
    sourceButton.focus()
    await userEvent.keyboard('{Enter}')
    expect(model.value).toEqual([...initialValue, 'alpha'])
    expect(document.activeElement).toBe(rowCheckbox('Alpha'))
    await expect.element(status).toHaveTextContent('Items moved to Source: 1')

    locale.value = zhCN
    await expect.element(page.getByRole('button', { name: '移入目标列表' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: '移回源列表' })).toBeVisible()
    await expect.element(page.getByRole('checkbox', { name: '全选源列表中的可见项目' })).toBeVisible()
    await expect.element(status).toHaveTextContent('已移动 1 项到源列表')
})

it.each([true, false])('相反方向的请求各自跟随父级确认，向右先确认 %s', async (rightFirst) => {
    const { model, moveRight, moveLeft } = mountForm(false)
    const status = page.getByRole('status')
    await checkRow('Alpha')
    await moveRight.click()
    await checkRow('Echo')
    await moveLeft.click()
    expect(document.activeElement).toBe(rowCheckbox('Echo'))
    model.value = rightFirst ? [...initialValue, 'alpha'] : ['delta']
    await expect.element(status).toHaveTextContent(rightFirst ? 'Items moved to Target: 1' : 'Items moved to Source: 1')
    expect(document.activeElement).toBe(rowCheckbox(rightFirst ? 'Echo' : 'Delta'))
    model.value = ['delta', 'alpha']
    await expect.element(status).toHaveTextContent(rightFirst ? 'Items moved to Source: 1' : 'Items moved to Target: 1')
    expect(document.activeElement).toBe(rowCheckbox('Delta'))
})

it('父级保持原值时将焦点还给原项目', async () => {
    const { model, moveRight } = mountForm(false)
    await checkRow('Alpha')
    const button = moveRight.element() as HTMLElement
    button.focus()
    await userEvent.keyboard('{Enter}')
    expect(model.value).toEqual(initialValue)
    expect(document.activeElement).toBe(rowCheckbox('Alpha'))
    const status = page.getByRole('status')
    await expect.element(status).toHaveTextContent(/^$/)

    model.value = [...initialValue]
    await nextTick()
    const sourceCheckbox = rowCheckbox('Alpha')
    expect(document.activeElement).toBe(sourceCheckbox)
    model.value = [...initialValue, 'alpha']
    await expect.poll(() => rowCheckbox('Alpha')).not.toBe(sourceCheckbox)
    await expect.element(status).toHaveTextContent(/^$/)
})

it.each([true, false])('父级稍后接受末项移动，遵循当前焦点归属（留在列表：%s）', async (keepFocus) => {
    const { model, update, moveRight, title } = mountForm(false)
    model.value = [...initialValue, 'alpha']
    await nextTick()
    await checkRow('Beta')
    const button = moveRight.element() as HTMLElement
    button.focus()
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(rowCheckbox('Beta'))
    const status = page.getByRole('status')
    await expect.element(status).toHaveTextContent(/^$/)
    if (!keepFocus) await title.click()

    const request = update.mock.lastCall![0]
    model.value = request
    await expect.element(status).toHaveTextContent('Items moved to Target: 1')
    expect(document.activeElement).toBe(keepFocus ? rowCheckbox('Beta') : title.element())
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
