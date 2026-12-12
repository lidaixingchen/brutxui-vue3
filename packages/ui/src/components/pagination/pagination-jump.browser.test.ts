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
