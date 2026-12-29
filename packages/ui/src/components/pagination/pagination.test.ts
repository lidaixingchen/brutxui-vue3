import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import Pagination from './Pagination.vue'
import { paginationButtonVariants } from './pagination-variants'

const FIRST_PAGE = 1
const FIRST_PAGES_COUNT = 3
const DEFAULT_SIBLING_COUNT = 1
const globalProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

function getPageNumbers(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('button[aria-label^="Go to page"]').map((btn) => Number(btn.text()))
}

function getDotsCount(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('button[aria-label="Jump pages"]').length
}

function getNavigationIcons(wrapper: ReturnType<typeof mount>) {
    return [en.pagination.firstPage, en.pagination.previousPage, en.pagination.nextPage, en.pagination.lastPage]
        .map(label => wrapper.get(`button[aria-label="${label}"]`).get('svg'))
}

describe('Pagination', () => {
    it('uses the supplied navigation label when several pagers share a page', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: FIRST_PAGE, 'aria-label': 'Orders' },
            ...globalProvide,
        })
        expect(wrapper.get('nav').attributes('aria-label')).toBe('Orders')
    })

    it('renders with default props', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1 },
            ...globalProvide,
        })
        expect(wrapper.find('nav').exists()).toBe(true)
        expect(wrapper.find('nav').attributes('role')).toBe('navigation')
        expect(wrapper.find('nav').attributes('aria-label')).toBe('pagination')
    })

    it('emits update:modelValue when page is clicked', async () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1 },
            ...globalProvide,
        })
        const pageButtons = wrapper.findAll('button[aria-label^="Go to page"]')
        expect(pageButtons.length).toBeGreaterThan(0)
        await pageButtons[1].trigger('click')
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([2])
    })

    it('shows correct page numbers', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3 },
            ...globalProvide,
        })
        const pageButtons = wrapper.findAll('button[aria-label^="Go to page"]')
        const pageNumbers = pageButtons.map((btn) => btn.text())
        expect(pageNumbers).toContain('1')
        expect(pageNumbers).toContain('3')
        expect(pageNumbers).toContain('5')
    })

    it('applies custom class', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, class: 'custom-pagination' },
            ...globalProvide,
        })
        expect(wrapper.find('nav').classes()).toContain('custom-pagination')
    })

    it('highlights current page', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3 },
            ...globalProvide,
        })
        const activePage = wrapper.find('button[aria-current="page"]')
        expect(activePage.exists()).toBe(true)
        expect(activePage.text()).toBe('3')
    })

    it('disables previous button on first page', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1 },
            ...globalProvide,
        })
        const prevButton = wrapper.find('button[aria-label="Go to previous page"]')
        expect(prevButton.attributes('disabled')).toBeDefined()
    })

    it('disables next button on last page', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 5 },
            ...globalProvide,
        })
        const nextButton = wrapper.find('button[aria-label="Go to next page"]')
        expect(nextButton.attributes('disabled')).toBeDefined()
    })

    it('shows first and last buttons when showFirstLast is true', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, showFirstLast: true },
            ...globalProvide,
        })
        expect(wrapper.find('button[aria-label="Go to first page"]').exists()).toBe(true)
        expect(wrapper.find('button[aria-label="Go to last page"]').exists()).toBe(true)
    })

    it('hides first and last buttons when showFirstLast is false', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, showFirstLast: false },
            ...globalProvide,
        })
        expect(wrapper.find('button[aria-label="Go to first page"]').exists()).toBe(false)
        expect(wrapper.find('button[aria-label="Go to last page"]').exists()).toBe(false)
    })

    it('shows page counter when showPageNumbers is false', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3, showPageNumbers: false },
            ...globalProvide,
        })
        expect(wrapper.text()).toContain('3 / 5')
    })

    it('shows dots for large page ranges', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 20, modelValue: 10 },
            ...globalProvide,
        })
        expect(getDotsCount(wrapper)).toBeGreaterThan(0)
    })

    it('emits correct page when first button clicked', async () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3, showFirstLast: true },
            ...globalProvide,
        })
        await wrapper.find('button[aria-label="Go to first page"]').trigger('click')
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([1])
    })

    it('emits correct page when last button clicked', async () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3, showFirstLast: true },
            ...globalProvide,
        })
        await wrapper.find('button[aria-label="Go to last page"]').trigger('click')
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([5])
    })

    it('emits correct page when next button clicked', async () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3 },
            ...globalProvide,
        })
        await wrapper.find('button[aria-label="Go to next page"]').trigger('click')
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([4])
    })

    it('emits correct page when previous button clicked', async () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 3 },
            ...globalProvide,
        })
        await wrapper.find('button[aria-label="Go to previous page"]').trigger('click')
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([2])
    })

    it('shows right dots only when current page is near start', () => {
        const totalPages = 10
        const currentPage = FIRST_PAGE
        const wrapper = mount(Pagination, {
            props: { totalPages, modelValue: currentPage },
            ...globalProvide,
        })
        const leftEndIndex = FIRST_PAGES_COUNT + 2 * DEFAULT_SIBLING_COUNT
        const expectedPages = [
            ...Array.from({ length: leftEndIndex }, (_, i) => i + FIRST_PAGE),
            totalPages,
        ]
        expect(getPageNumbers(wrapper)).toEqual(expectedPages)
        expect(getDotsCount(wrapper)).toBe(1)
    })

    it('shows left dots only when current page is near end', () => {
        const totalPages = 10
        const currentPage = totalPages
        const wrapper = mount(Pagination, {
            props: { totalPages, modelValue: currentPage },
            ...globalProvide,
        })
        const rightEndIndex = FIRST_PAGES_COUNT + 2 * DEFAULT_SIBLING_COUNT
        const expectedPages = [
            FIRST_PAGE,
            ...Array.from({ length: rightEndIndex }, (_, i) => totalPages - rightEndIndex + i + 1),
        ]
        expect(getPageNumbers(wrapper)).toEqual(expectedPages)
        expect(getDotsCount(wrapper)).toBe(1)
    })

    it('shows both left and right dots when current page is in the middle', () => {
        const totalPages = 10
        const currentPage = 5
        const wrapper = mount(Pagination, {
            props: { totalPages, modelValue: currentPage },
            ...globalProvide,
        })
        const leftSiblingIndex = currentPage - DEFAULT_SIBLING_COUNT
        const rightSiblingIndex = currentPage + DEFAULT_SIBLING_COUNT
        const middlePages = Array.from(
            { length: rightSiblingIndex - leftSiblingIndex + 1 },
            (_, i) => leftSiblingIndex + i
        )
        const expectedPages = [FIRST_PAGE, ...middlePages, totalPages]
        expect(getPageNumbers(wrapper)).toEqual(expectedPages)
        expect(getDotsCount(wrapper)).toBe(2)
    })

    it('applies rounded variant classes', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, variant: 'rounded' },
            ...globalProvide,
        })
        expect(wrapper.find('nav').classes()).toContain('[&_button]:rounded-brutal')
    })

    it('applies minimal variant classes', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, variant: 'minimal' },
            ...globalProvide,
        })
        expect(wrapper.find('nav').classes()).toContain('[&_button]:border-transparent')
        expect(wrapper.find('nav').classes()).toContain('[&_button]:shadow-none')
    })

    it('applies sm size classes', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, size: 'sm' },
            ...globalProvide,
        })
        expect(wrapper.find('nav').classes()).toContain('gap-1')
    })

    it('applies lg size classes', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, size: 'lg' },
            ...globalProvide,
        })
        expect(wrapper.find('nav').classes()).toContain('gap-3')
    })

    it('links nav icon size to default pagination size', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, showFirstLast: true },
            ...globalProvide,
        })
        const icons = getNavigationIcons(wrapper)
        expect(icons.length).toBeGreaterThan(0)
        for (const icon of icons) {
            expect(icon.classes()).toContain('h-4')
            expect(icon.classes()).toContain('w-4')
        }
    })

    it('links nav icon size to sm pagination size', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, size: 'sm', showFirstLast: true },
            ...globalProvide,
        })
        const icons = getNavigationIcons(wrapper)
        expect(icons.length).toBeGreaterThan(0)
        for (const icon of icons) {
            expect(icon.classes()).toContain('h-3')
            expect(icon.classes()).toContain('w-3')
            expect(icon.classes()).not.toContain('h-4')
        }
    })

    it('links nav icon size to lg pagination size', () => {
        const wrapper = mount(Pagination, {
            props: { totalPages: 5, modelValue: 1, size: 'lg', showFirstLast: true },
            ...globalProvide,
        })
        const icons = getNavigationIcons(wrapper)
        expect(icons.length).toBeGreaterThan(0)
        for (const icon of icons) {
            expect(icon.classes()).toContain('h-5')
            expect(icon.classes()).toContain('w-5')
            expect(icon.classes()).not.toContain('h-4')
        }
    })

    it('respects siblingCount prop for wider middle range', () => {
        const siblingCount = 2
        const totalPages = 20
        const currentPage = 10
        const wrapper = mount(Pagination, {
            props: { totalPages, modelValue: currentPage, siblingCount },
            ...globalProvide,
        })
        const leftSiblingIndex = currentPage - siblingCount
        const rightSiblingIndex = currentPage + siblingCount
        const middlePages = Array.from(
            { length: rightSiblingIndex - leftSiblingIndex + 1 },
            (_, i) => leftSiblingIndex + i
        )
        const expectedPages = [FIRST_PAGE, ...middlePages, totalPages]
        expect(getPageNumbers(wrapper)).toEqual(expectedPages)
        expect(getDotsCount(wrapper)).toBe(2)
    })

    describe('jump event', () => {
        it('emits jump when dots button is clicked', async () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 20, modelValue: 10 },
                ...globalProvide,
            })
            const dotsButton = wrapper.find('button[aria-label="Jump pages"]')
            expect(dotsButton.exists()).toBe(true)
            await dotsButton.trigger('click')
            expect(wrapper.emitted('jump')).toBeTruthy()
            expect(wrapper.emitted('jump')!.length).toBe(1)
        })

        it('emits jump for each dots button clicked', async () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 20, modelValue: 10 },
                ...globalProvide,
            })
            const dotsButtons = wrapper.findAll('button[aria-label="Jump pages"]')
            expect(dotsButtons.length).toBe(2)
            await dotsButtons[0].trigger('click')
            await dotsButtons[1].trigger('click')
            expect(wrapper.emitted('jump')!.length).toBe(2)
        })
    })

    describe('jumper (quick page jump)', () => {
        it('renders jumper input when layout includes jumper', () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 5, modelValue: 1, layout: 'prev, pager, next, jumper' },
                ...globalProvide,
            })
            const input = wrapper.find('input')
            expect(input.exists()).toBe(true)
        })

        it('does not render jumper input when layout does not include jumper', () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 5, modelValue: 1, layout: 'prev, pager, next' },
                ...globalProvide,
            })
            const input = wrapper.find('input')
            expect(input.exists()).toBe(false)
        })

        it('emits update:modelValue when enter is pressed with a valid page number', async () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 10, modelValue: 1 },
                ...globalProvide,
            })
            const input = wrapper.find('input')
            expect(input.exists()).toBe(true)

            await input.setValue('5')
            await input.trigger('keydown.enter')

            expect(wrapper.emitted('update:modelValue')).toBeTruthy()
            expect(wrapper.emitted('update:modelValue')![0]).toEqual([5])
        })

        it('does not emit update:modelValue when enter is pressed with invalid values', async () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 10, modelValue: 1 },
                ...globalProvide,
            })
            const input = wrapper.find('input')

            // Invalid non-numeric input
            await input.setValue('abc')
            await input.trigger('keydown.enter')
            expect(wrapper.emitted('update:modelValue')).toBeFalsy()

            // Out of bounds page number
            await input.setValue('15')
            await input.trigger('keydown.enter')
            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })
    })

    describe('total edge cases & onPageSizeChange', () => {
        it('computes totalPages as at least 1 when total is 0', () => {
            const wrapper = mount(Pagination, {
                props: { total: 0, pageSize: 10, modelValue: 1 },
                ...globalProvide,
            })
            const pageButtons = wrapper.findAll('button[aria-label^="Go to page"]')
            expect(pageButtons.length).toBe(1)
            expect(pageButtons[0].text()).toBe('1')
        })

        it('clamps modelValue correctly on pageSize change when totalPages is provided', async () => {
            const wrapper = mount(Pagination, {
                props: { totalPages: 5, modelValue: 8, layout: 'sizes, pager' },
                ...globalProvide,
            })
            // pageSize 改变，由于 modelValue (8) > totalPages (5)，应发出 update:modelValue 5
            const vm = wrapper.vm as any
            vm.onPageSizeChange(20)
            expect(wrapper.emitted('update:modelValue')).toBeTruthy()
            expect(wrapper.emitted('update:modelValue')![0]).toEqual([5])
        })

        it('safely handles non-positive pageSize on change without emitting Infinity', () => {
            const wrapper = mount(Pagination, {
                props: { total: 100, modelValue: 10 },
                ...globalProvide,
            })
            const vm = wrapper.vm as any
            vm.onPageSizeChange(0)
            // 不会发出基于 Infinity 的非法页码更新
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        })
    })
})

describe('Pagination 打卡机卡片槽', () => {
    it('激活页向上微突并以双重粗边框锁定', () => {
        const classTokens = paginationButtonVariants({ isActive: true }).split(/\s+/)
        expect(classTokens).toContain('-translate-y-0.5')
        expect(classTokens).toContain('border-4')
        expect(classTokens).toContain('border-double')
    })

    it('非激活页保持常规单边框', () => {
        const classTokens = paginationButtonVariants({ isActive: false }).split(/\s+/)
        expect(classTokens).not.toContain('border-double')
    })
})
