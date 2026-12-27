import { afterEach, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en, zhCN } from '@/locales'
import { mount } from '@/test/browser-mount'
import Pagination from './Pagination.vue'

let mounted: ReturnType<typeof mount> | undefined
afterEach(() => mounted?.unmount())

it('为跳页输入提供双语名称及有效范围，并且只接受范围内的整数', async () => {
    const locale = ref(zhCN)
    const currentPage = ref(1)
    const totalPages = ref(6)
    const onPageChange = vi.fn((next: number) => { currentPage.value = next })
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault())
    mounted = mount(defineComponent(() => {
        provideLocale(locale)
        return () => h('form', { onSubmit }, [
            h(Pagination, {
                modelValue: currentPage.value,
                totalPages: totalPages.value,
                layout: 'pager,jumper',
                'onUpdate:modelValue': onPageChange,
            }),
        ])
    }))

    const input = page.getByRole('textbox')
    await expect.element(input).toHaveAccessibleName('跳转到第几页')
    await expect.element(input).toHaveAccessibleDescription('请输入 1 至 6 之间的整数页码')
    locale.value = en
    await expect.element(input).toHaveAccessibleName('Jump to page number')
    await expect.element(input).toHaveAccessibleDescription('Enter a whole page number from 1 to 6')
    totalPages.value = 5
    await expect.element(input).toHaveAccessibleDescription('Enter a whole page number from 1 to 5')

    for (const value of ['0', '6', '3.5', '3abc']) {
        await input.fill(value)
        await userEvent.keyboard('{Enter}')
        await expect.element(input).toHaveAttribute('aria-invalid', 'true')
        await expect.element(input).toHaveValue(value)
        await expect.element(page.getByRole('button', { name: 'Go to page 1' })).toHaveAttribute('aria-current', 'page')
    }
    expect(onPageChange).not.toHaveBeenCalled()

    await input.fill('6')
    await userEvent.keyboard('{Enter}')
    await expect.element(input).toHaveAttribute('aria-invalid', 'true')
    totalPages.value = 6
    await expect.element(input).not.toHaveAttribute('aria-invalid', 'true')
    await expect.element(input).toHaveValue('6')
    totalPages.value = 5
    await expect.element(input).toHaveAttribute('aria-invalid', 'true')

    await input.fill('3')
    await userEvent.keyboard('{Enter}')
    await expect.element(input).toHaveValue('')
    await expect.element(input).not.toHaveAttribute('aria-invalid', 'true')
    await expect.element(page.getByRole('button', { name: 'Go to page 3' })).toHaveAttribute('aria-current', 'page')
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(3)
    expect(onSubmit).not.toHaveBeenCalled()
    totalPages.value = 0
    await expect.element(input).toBeDisabled()
    await expect.element(input).toHaveAccessibleDescription('There are no pages to jump to')
})

it('内置省略号将焦点和选区留给跳页输入框', async () => {
    const initialPage = 10
    const totalPages = 20
    const draft = '12'
    const change = vi.fn()
    mounted = mount(Pagination, {
        props: { modelValue: initialPage, totalPages, 'onUpdate:modelValue': change },
    })
    const input = page.getByRole('textbox')
    await input.fill(draft)
    const dots = page.getByRole('button', { name: zhCN.pagination.jumpPages })
    for (const target of [dots.first(), dots.last()]) {
        target.element().focus()
        await userEvent.keyboard('[Enter]')
        expect(document.activeElement).toBe(input.element())
        const field = input.element() as HTMLInputElement
        expect([field.selectionStart, field.selectionEnd]).toEqual([0, draft.length])
    }
    expect(change).not.toHaveBeenCalled()
    await userEvent.keyboard('3[Enter]')
    expect(change).toHaveBeenCalledExactlyOnceWith(3)
})

it.each(['pager', 'pager,jumper'])('自定义跳页在 %s 布局中保留调用方的焦点和页码', async layout => {
    const change = vi.fn()
    const onJump = vi.fn()
    mounted = mount(Pagination, {
        props: { modelValue: 10, totalPages: 20, layout, onJump, 'onUpdate:modelValue': change },
    })
    const dots = page.getByRole('button', { name: zhCN.pagination.jumpPages }).first()
    dots.element().focus()
    await userEvent.keyboard('[Space]')
    expect(onJump).toHaveBeenCalledExactlyOnceWith()
    expect(change).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(dots.element())
})

it('一次性跳页处理完成后继续使用内置页码跳转', async () => {
    const jump = vi.fn()
    const change = vi.fn()
    mounted = mount(Pagination, {
        props: { modelValue: 1, totalPages: 20, layout: 'pager', onJumpOnce: jump, 'onUpdate:modelValue': change },
    })

    const dots = page.getByRole('button', { name: zhCN.pagination.jumpPages }).first()
    await dots.click()
    expect(jump).toHaveBeenCalledTimes(1)
    expect(change).not.toHaveBeenCalled()
    await dots.click()
    expect(jump).toHaveBeenCalledTimes(1)
    expect(change).toHaveBeenCalledExactlyOnceWith(6)
})

it.each([
    { current: 1, direction: 'next', expected: 6 },
    { current: 10, direction: 'previous', expected: 8 },
    { current: 10, direction: 'next', expected: 12 },
    { current: 20, direction: 'previous', expected: 15 },
] as const)('精简页码从 $current 选择 $direction 侧最近的折叠页 $expected', async ({ current, direction, expected }) => {
    const change = vi.fn()
    mounted = mount(Pagination, {
        props: { modelValue: current, totalPages: 20, layout: 'pager', 'onUpdate:modelValue': change },
    })
    const dots = page.getByRole('button', { name: zhCN.pagination.jumpPages })
    await (direction === 'next' ? dots.last() : dots.first()).click()
    expect(change).toHaveBeenCalledExactlyOnceWith(expected)
})
