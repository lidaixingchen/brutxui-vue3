import { ref, readonly, computed, watch, toValue, isRef, isReadonly, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { DEFAULT_PAGE_SIZE } from '../lib/defaults'

export { DEFAULT_PAGE_SIZE }

export interface UseDataTablePaginationOptions {
    paginated: MaybeRefOrGetter<boolean | undefined>
    /** 可写 ref 以回写后的值为准，其余来源作为本地条数的初始值，并同步响应式更新。 */
    pageSize: MaybeRefOrGetter<number | undefined>
    totalItems: MaybeRefOrGetter<number>
}

export interface UseDataTablePaginationReturn {
    currentPage: Readonly<Ref<number>>
    currentPageSize: Readonly<Ref<number>>
    totalPages: ComputedRef<number>
    paginatedData: <T>(data: T[]) => T[]
    goToPage: (page: number) => boolean
    setPageSize: (size: number) => void
}

/** pageSize 合法性校验：必须是有限正整数（NaN/Infinity/0/负数/小数均非法） */
function isValidPageSize(size: number | undefined): size is number {
    return size !== undefined && Number.isFinite(size) && size > 0 && Number.isInteger(size)
}

export function useDataTablePagination(options: UseDataTablePaginationOptions): UseDataTablePaginationReturn {
    const firstPage = 1
    const storedPage = ref(firstPage)
    const source = options.pageSize
    const writableSize = isRef(source) && !isReadonly(source) ? source as Ref<number | undefined> : undefined
    const localSize = ref(toValue(source))
    const currentPageSize = computed(() => {
        const size = writableSize ? writableSize.value : localSize.value
        return isValidPageSize(size) ? size : DEFAULT_PAGE_SIZE
    })

    const totalPages = computed(() => {
        const total = toValue(options.totalItems)
        // NaN/Infinity 会使 totalPages 为 NaN，进而无法钳制当前页，统一拦截为非有限值
        const safeTotal = Number.isFinite(total) && total > 0 ? total : 0
        return Math.max(firstPage, Math.ceil(safeTotal / currentPageSize.value))
    })
    const currentPage = computed(() => Math.min(storedPage.value, totalPages.value))

    if (!writableSize) {
        watch(() => toValue(options.pageSize), (size) => { localSize.value = size }, { flush: 'sync' })
    }

    // 保存夹取后的页码，避免筛选范围恢复时跳回已离开的页。
    watch(totalPages, () => {
        storedPage.value = currentPage.value
    }, { flush: 'sync' })

    function paginatedData<T>(data: T[]): T[] {
        if (toValue(options.paginated) !== true) return data
        const start = (currentPage.value - firstPage) * currentPageSize.value
        return data.slice(start, start + currentPageSize.value)
    }

    function goToPage(requestedPage: number): boolean {
        if (!Number.isInteger(requestedPage) || requestedPage < firstPage) return false
        const newPage = Math.min(requestedPage, totalPages.value)
        if (newPage === currentPage.value) return false
        storedPage.value = newPage
        return true
    }

    function setPageSize(size: number) {
        if (!isValidPageSize(size)) return
        const previousSize = currentPageSize.value
        if (writableSize) writableSize.value = size
        else localSize.value = size

        const confirmedSize = currentPageSize.value
        if (confirmedSize === size || confirmedSize !== previousSize) storedPage.value = firstPage
    }

    return {
        currentPage: readonly(currentPage),
        currentPageSize: readonly(currentPageSize),
        totalPages,
        paginatedData,
        goToPage,
        setPageSize,
    }
}
