import { computed, nextTick, readonly, ref, watch } from 'vue'
import { DEFAULT_PAGE_SIZE, useDataTablePagination } from './useDataTablePagination'

const data = Array.from({ length: 25 }, (_, i) => ({ id: i + 1 }))

describe('useDataTablePagination', () => {
    it('totalPages is ceil(totalItems / pageSize)', () => {
        const { totalPages } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        expect(totalPages.value).toBe(3)
    })

    it('totalPages is at least 1', () => {
        const { totalPages } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 0,
        })
        expect(totalPages.value).toBe(1)
    })

    it('paginatedData slices by current page and size', () => {
        const { paginatedData } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        expect(paginatedData(data)).toHaveLength(10)
        expect(paginatedData(data)[0].id).toBe(1)
    })

    it('returns full data when paginated is false', () => {
        const { paginatedData } = useDataTablePagination({
            paginated: () => false,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        expect(paginatedData(data)).toHaveLength(25)
    })

    it('goToPage moves to valid page and returns true', () => {
        const { currentPage, goToPage } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        expect(goToPage(2)).toBe(true)
        expect(currentPage.value).toBe(2)
    })

    it('goToPage rejects page numbers below the first page', () => {
        const { currentPage, goToPage } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        goToPage(2)
        expect(goToPage(-5)).toBe(false)
        expect(currentPage.value).toBe(2)
    })

    it('goToPage clamps above totalPages', () => {
        const { currentPage, goToPage } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        goToPage(999)
        expect(currentPage.value).toBe(3)
    })

    it('goToPage returns false when same page', () => {
        const { goToPage } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        expect(goToPage(1)).toBe(false)
    })

    it('setPageSize updates size and resets to page 1', () => {
        const { currentPage, currentPageSize, goToPage, setPageSize } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        goToPage(3)
        setPageSize(20)
        expect(currentPageSize.value).toBe(20)
        expect(currentPage.value).toBe(1)
    })

    it('synchronously clamps the page and keeps it when the row count recovers', async () => {
        const totalItems = ref(data.length)
        const pageUpdates: number[] = []
        const stop = watch(totalItems, () => {
            pageUpdates.push(currentPage.value)
        }, { flush: 'sync' })
        const { currentPage, totalPages, goToPage, paginatedData } = useDataTablePagination({
            paginated: true,
            pageSize: DEFAULT_PAGE_SIZE,
            totalItems,
        })
        expect(goToPage(3)).toBe(true)
        expect(currentPage.value).toBe(3)

        totalItems.value = DEFAULT_PAGE_SIZE + 1
        expect(totalPages.value).toBe(2)
        expect(currentPage.value).toBe(2)
        expect(paginatedData(data.slice(0, totalItems.value))).toEqual([data[DEFAULT_PAGE_SIZE]])
        expect(goToPage(3)).toBe(false)

        totalItems.value = data.length
        expect(currentPage.value).toBe(2)
        totalItems.value = 0
        expect(totalPages.value).toBe(1)
        expect(currentPage.value).toBe(1)
        expect(paginatedData([])).toEqual([])
        expect(goToPage(1)).toBe(false)
        totalItems.value = data.length
        stop()
        expect(pageUpdates).toEqual([2, 2, 1, 1])
        await nextTick()
        expect(currentPage.value).toBe(1)
    })

    it('applies external page-size updates synchronously and writes the command to a writable ref', () => {
        const pageSize = ref(DEFAULT_PAGE_SIZE)
        const { currentPage, currentPageSize, totalPages, goToPage, paginatedData, setPageSize } = useDataTablePagination({
            paginated: true,
            pageSize,
            totalItems: data.length,
        })
        goToPage(3)
        pageSize.value = data.length - 1
        expect(currentPageSize.value).toBe(pageSize.value)
        expect(totalPages.value).toBe(2)
        expect(currentPage.value).toBe(2)
        expect(paginatedData(data)).toEqual(data.slice(-1))

        setPageSize(DEFAULT_PAGE_SIZE)
        expect(pageSize.value).toBe(DEFAULT_PAGE_SIZE)
        expect(currentPage.value).toBe(1)
        expect(paginatedData(data)).toEqual(data.slice(0, DEFAULT_PAGE_SIZE))
        goToPage(3)
        setPageSize(DEFAULT_PAGE_SIZE)
        expect(currentPage.value).toBe(1)
    })

    it.each([
        { confirm: (size: number) => size, size: 6, totalPages: 5, page: 1, start: 0 },
        { confirm: (size: number) => Math.min(size, 4), size: 4, totalPages: 7, page: 1, start: 0 },
        { confirm: () => 2, size: 2, totalPages: 13, page: 2, start: 2 },
    ])('uses the writable computed confirmation $size', ({ confirm, size, totalPages, page, start }) => {
        const storedSize = ref(2)
        const pageSize = computed({
            get: () => storedSize.value,
            set: (requested: number) => { storedSize.value = confirm(requested) },
        })
        const pagination = useDataTablePagination({ paginated: true, pageSize, totalItems: data.length })
        pagination.goToPage(2)
        pagination.setPageSize(6)
        expect(storedSize.value).toBe(size)
        expect(pagination.currentPageSize.value).toBe(size)
        expect(pagination.totalPages.value).toBe(totalPages)
        expect(pagination.currentPage.value).toBe(page)
        expect(pagination.paginatedData(data)).toEqual(data.slice(start, start + size))
    })

    it('uses local size commands and tracks a readonly size source', () => {
        const pageSize = ref(DEFAULT_PAGE_SIZE)
        const { currentPage, currentPageSize, goToPage, setPageSize } = useDataTablePagination({
            paginated: true,
            pageSize: readonly(pageSize),
            totalItems: data.length,
        })
        goToPage(3)
        setPageSize(0)
        expect(currentPage.value).toBe(3)
        setPageSize(data.length)
        expect(pageSize.value).toBe(DEFAULT_PAGE_SIZE)
        expect(currentPageSize.value).toBe(data.length)
        expect(currentPage.value).toBe(1)

        pageSize.value = NaN
        expect(currentPageSize.value).toBe(DEFAULT_PAGE_SIZE)
    })

    it('defaults pageSize to 10 when undefined', () => {
        const { currentPageSize } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => undefined,
            totalItems: () => 25,
        })
        expect(currentPageSize.value).toBe(10)
    })

    it('protects currentPage and currentPageSize with readonly view', () => {
        const { currentPage, currentPageSize } = useDataTablePagination({
            paginated: () => true,
            pageSize: () => 10,
            totalItems: () => 25,
        })
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
        // @ts-expect-error - testing runtime readonly guard
        currentPage.value = 99
        // @ts-expect-error - testing runtime readonly guard
        currentPageSize.value = 50
        expect(currentPage.value).toBe(1)
        expect(currentPageSize.value).toBe(DEFAULT_PAGE_SIZE)
        expect(warnSpy).toHaveBeenCalled()
        warnSpy.mockRestore()
    })
})
