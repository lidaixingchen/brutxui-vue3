import { afterEach, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, onUpdated, ref } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en, zhCN } from '@/locales'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import Pagination from './Pagination.vue'

let mounted: ReturnType<typeof mount> | undefined
afterEach(() => mounted?.unmount())

it.each([
    { initial: 1, target: 5 },
    { initial: 10, target: 11 },
    { initial: 98, target: 96 },
])('从第 $initial 页选到第 $target 页时，页码范围变化后保留键盘焦点', async ({ initial, target }) => {
    const current = ref(initial)
    mounted = mount(defineComponent(() => () => h(Pagination, {
        layout: 'prev,pager,next', modelValue: current.value, totalPages: 100,
        'onUpdate:modelValue': value => { current.value = value },
    })))
    const button = page.getByRole('button', { name: `第 ${target} 页`, exact: true })
    const original = button.element() as HTMLButtonElement
    original.focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(button).toHaveAttribute('aria-current', 'page')
    expect(document.activeElement).toBe(original)
})

it.each([
    { control: zhCN.pagination.firstPage, initial: 5, expected: '第 1 页', numbers: true },
    { control: zhCN.pagination.lastPage, initial: 5, expected: '第 10 页', numbers: true },
    { control: zhCN.pagination.previousPage, initial: 2, expected: zhCN.pagination.nextPage, numbers: false },
    { control: zhCN.pagination.nextPage, initial: 9, expected: zhCN.pagination.previousPage, numbers: false },
])('操作 $control 到达边界后，焦点落在 $expected', async ({ control, initial, expected, numbers }) => {
    const current = ref(initial)
    mounted = mount(defineComponent(() => () => h(Pagination, {
        layout: 'prev,pager,next', modelValue: current.value, totalPages: 10, showPageNumbers: numbers,
        'onUpdate:modelValue': value => { current.value = value },
    })))
    const button = page.getByRole('button', { name: control })
    const original = button.element() as HTMLButtonElement
    original.focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(button).toBeDisabled()
    await expect.element(page.getByRole('button', { name: expected, exact: true })).toHaveFocus()
})

it('容量和页码保持时从页码布局切换到简洁布局，焦点接续到可用的翻页按钮', async () => {
    const numbers = ref(true)
    mounted = mount(defineComponent(() => () => h(Pagination, {
        layout: 'prev,pager,next', modelValue: 1, totalPages: 10, showPageNumbers: numbers.value,
    })))
    const first = page.getByRole('button', { name: '第 1 页', exact: true }).element() as HTMLButtonElement
    first.focus()
    numbers.value = false
    await expect.element(page.getByRole('button', { name: zhCN.pagination.nextPage })).toHaveFocus()
})

it('翻页后保留父级主动设置的焦点', async () => {
    const current = ref(2)
    const results = ref<HTMLElement | null>(null)
    mounted = mount(defineComponent(() => {
        onUpdated(() => results.value?.focus())
        return () => h('section', [
            h('h2', { ref: results, tabindex: -1 }, '搜索结果'),
            h(Pagination, {
                layout: 'prev,pager,next', modelValue: current.value, totalPages: 10,
                'onUpdate:modelValue': value => { current.value = value },
            }),
        ])
    }))
    const previous = page.getByRole('button', { name: zhCN.pagination.previousPage }).element() as HTMLButtonElement
    previous.focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('heading')).toHaveFocus()
})

it('四个翻页图标随局部排版方向切换并保留对应操作', async () => {
    const current = ref(4)
    mounted = mount(defineComponent(() => () => h('section', { dir: 'ltr' }, [
        h(Pagination, {
            layout: 'prev,pager,next', modelValue: current.value, totalPages: 10,
            'onUpdate:modelValue': value => { current.value = value },
        }),
    ])))
    const host = mounted.element as HTMLElement
    const rotations = () => [...host.querySelectorAll('nav button svg')].map(icon => getComputedStyle(icon).rotate)
    host.style.direction = 'rtl'
    await expect.poll(rotations).toEqual(Array(4).fill('180deg'))
    await userEvent.click(page.getByRole('button', { name: zhCN.pagination.nextPage }))
    expect(current.value).toBe(5)
    host.style.direction = 'ltr'
    await expect.poll(rotations).toEqual(Array(4).fill('none'))
    await userEvent.click(page.getByRole('button', { name: zhCN.pagination.previousPage }))
    expect(current.value).toBe(4)
})

it('切换语言时同步已选条数的可见文案、触发器名称和选项名称', async () => {
    const locale = ref(zhCN)
    const size = 10
    mounted = mount(defineComponent(() => {
        provideLocale(locale)
        return () => h(Pagination, { modelValue: 1, pageSize: size, layout: 'sizes' })
    }))

    const trigger = page.getByRole('combobox', { includeHidden: true })
    await expect.element(trigger).toHaveAccessibleName(zhCN.pagination.perPage)
    await expect.element(trigger).toHaveTextContent('10 条/页')
    locale.value = en
    await expect.element(trigger).toHaveAccessibleName(en.pagination.perPage)
    await expect.element(trigger).toHaveTextContent('10 / page')

    await userEvent.click(trigger)
    await expect.element(page.getByRole('option', { name: '10 / page' })).toHaveFocus()
    locale.value = zhCN
    await expect.element(trigger).toHaveAttribute('aria-label', zhCN.pagination.perPage)
    await expect.element(trigger).toHaveTextContent('10 条/页')
    await expect.element(page.getByRole('option', { name: '10 条/页', selected: true })).toHaveFocus()
})

it.each(['pointer', 'keyboard'] as const)('展开后禁用时阻止 %s 更改条数和页码，重新启用后恢复选择', async (input) => {
    const disabled = ref(false)
    const initialSize = 10
    const pageSize = ref(initialSize)
    const currentPage = ref(4)
    const nextSize = 20
    const total = 40
    const sizeChange = vi.fn((size: number) => { pageSize.value = size })
    const pageChange = vi.fn((value: number) => { currentPage.value = value })
    mounted = mount(defineComponent(() => {
        provideLocale(en)
        return () => h(Pagination, {
            disabled: disabled.value,
            modelValue: currentPage.value,
            pageSize: pageSize.value,
            pageSizes: [initialSize, nextSize],
            total,
            layout: 'sizes,pager',
            'onUpdate:pageSize': sizeChange,
            'onUpdate:modelValue': pageChange,
        })
    }))

    const trigger = page.getByRole('combobox', { includeHidden: true })
    const currentOption = page.getByRole('option', { name: '10 / page' })
    const nextOption = page.getByRole('option', { name: '20 / page' })
    await userEvent.click(trigger)
    await expect.element(currentOption).toHaveFocus()
    if (input === 'pointer') await userEvent.hover(nextOption)
    else await userEvent.keyboard('{ArrowDown}')
    await expect.element(nextOption).toHaveFocus()

    disabled.value = true
    await expect.element(trigger).toBeDisabled()
    if (input === 'pointer') {
        await commands.pressPrimaryPointer()
        await commands.releasePrimaryPointer()
    } else {
        await userEvent.keyboard('{Enter}')
    }
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
    expect(sizeChange).not.toHaveBeenCalled()
    expect(pageChange).not.toHaveBeenCalled()
    await expect.element(trigger).toHaveTextContent('10 / page')

    disabled.value = false
    await expect.element(trigger).toBeEnabled()
    await userEvent.click(trigger)
    await expect.element(currentOption).toHaveFocus()
    if (input === 'pointer') {
        await userEvent.click(nextOption)
    } else {
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(nextOption).toHaveFocus()
        await userEvent.keyboard('{Enter}')
    }
    await expect.element(trigger).toHaveTextContent('20 / page')
    expect(sizeChange).toHaveBeenCalledExactlyOnceWith(nextSize)
    expect(pageChange).toHaveBeenCalledExactlyOnceWith(total / nextSize)
})

it('布局重新显示条数选择器时保持菜单收起', async () => {
    const layout = ref('sizes,pager')
    mounted = mount(defineComponent(() => () => h(Pagination, {
        modelValue: 1,
        totalPages: 2,
        layout: layout.value,
    })))

    const trigger = page.getByRole('combobox', { includeHidden: true })
    await userEvent.click(trigger)
    await expect.element(page.getByRole('listbox')).toBeInTheDocument()
    layout.value = 'pager'
    await expect.element(trigger).not.toBeInTheDocument()
    layout.value = 'sizes,pager'
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
})

it.each(['one-way', 'refuse', 'delay', 'accept'] as const)('容量请求由父级 %s 时，页码按已生效容量收敛', async (policy) => {
    const initialPage = 9
    const initialSize = 10
    const requestedSize = 50
    const total = 100
    const currentPage = ref(initialPage)
    const pageSize = ref(initialSize)
    const sizeChange = vi.fn((size: number) => {
        if (policy === 'accept') pageSize.value = size
    })
    const pageChange = vi.fn((value: number) => { currentPage.value = value })
    mounted = mount(defineComponent(() => {
        provideLocale(en)
        return () => h(Pagination, {
            modelValue: currentPage.value,
            pageSize: pageSize.value,
            pageSizes: [initialSize, requestedSize],
            total,
            layout: 'sizes,pager',
            'onUpdate:pageSize': policy === 'one-way' ? undefined : sizeChange,
            'onUpdate:modelValue': pageChange,
        })
    }))

    const trigger = page.getByRole('combobox', { includeHidden: true })
    await userEvent.click(trigger)
    await userEvent.click(page.getByRole('option', { name: `${requestedSize} / page` }))
    if (policy !== 'one-way') expect(sizeChange).toHaveBeenCalledExactlyOnceWith(requestedSize)
    if (policy !== 'accept') {
        await expect.element(trigger).toHaveTextContent(`${initialSize} / page`)
        expect(currentPage.value).toBe(initialPage)
        expect(pageChange).not.toHaveBeenCalled()
        if (policy !== 'delay') return
        pageSize.value = requestedSize
    }
    await expect.element(trigger).toHaveTextContent(`${requestedSize} / page`)
    expect(pageChange).toHaveBeenCalledExactlyOnceWith(total / requestedSize)
    expect(currentPage.value).toBe(total / requestedSize)
})

it.each(['ordered', 'latest', 'external'] as const)('连续请求容量后处理 %s 回填', async (policy) => {
    const initialPage = 9
    const initialSize = 10
    const firstSize = 20
    const latestSize = 50
    const externalSize = 25
    const total = 100
    const currentPage = ref(initialPage)
    const pageSize = ref(initialSize)
    const requestSize = vi.fn()
    const updatePage = vi.fn((value: number) => { currentPage.value = value })
    mounted = mount(defineComponent(() => {
        provideLocale(en)
        return () => h(Pagination, {
            modelValue: currentPage.value,
            pageSize: pageSize.value,
            pageSizes: [initialSize, firstSize, externalSize, latestSize],
            total,
            layout: 'sizes,pager',
            'onUpdate:pageSize': requestSize,
            'onUpdate:modelValue': updatePage,
        })
    }))

    const trigger = page.getByRole('combobox', { includeHidden: true })
    for (const size of [firstSize, latestSize]) {
        await userEvent.click(trigger)
        await userEvent.click(page.getByRole('option', { name: `${size} / page` }))
    }
    expect(requestSize.mock.calls).toEqual([[firstSize], [latestSize]])
    expect(updatePage).not.toHaveBeenCalled()
    expect(currentPage.value).toBe(initialPage)

    if (policy === 'external') {
        pageSize.value = externalSize
        await expect.element(trigger).toHaveTextContent(`${externalSize} / page`)
        pageSize.value = latestSize
        await expect.element(trigger).toHaveTextContent(`${latestSize} / page`)
        expect(updatePage).not.toHaveBeenCalled()
        return
    }

    if (policy === 'ordered') {
        pageSize.value = firstSize
        await expect.element(trigger).toHaveTextContent(`${firstSize} / page`)
        expect(updatePage).toHaveBeenCalledExactlyOnceWith(total / firstSize)
    }
    pageSize.value = latestSize
    await expect.element(trigger).toHaveTextContent(`${latestSize} / page`)
    expect(updatePage.mock.calls).toEqual(policy === 'ordered'
        ? [[total / firstSize], [total / latestSize]]
        : [[total / latestSize]])
    expect(currentPage.value).toBe(total / latestSize)
})
