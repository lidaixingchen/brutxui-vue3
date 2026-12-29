<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from '@lucide/vue'
import type { FieldNameAttributes } from '@/lib/field-attributes'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { paginationVariants, paginationButtonVariants } from './pagination-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useElementRtl } from '@/lib/element-direction'
import { pageStepAttrs, usePaginationFocus } from '@/lib/pagination-focus'
import { useLocale } from '@/composables/useLocale'
import { useActionHandler } from '@/lib/action-handler'
import { DEFAULT_PAGE_SIZE_OPTIONS, DEFAULT_PAGE_SIZE } from '@/lib/defaults'
import Input from '../input/Input.vue'
import { SelectRoot, SelectValue } from 'reka-ui'
import SelectTrigger from '../select/SelectTrigger.vue'
import SelectContent from '../select/SelectContent.vue'
import SelectItem from '../select/SelectItem.vue'

const { t } = useLocale()

type PaginationVariantProps = VariantProps<typeof paginationVariants>

const FIRST_PAGE = 1
const MIN_PAGE_THRESHOLD = 2
const FIRST_PAGES_COUNT = 3
const ELLIPSIS_COUNT = 1

interface PaginationProps extends /* @vue-ignore */ FieldNameAttributes {
    modelValue: number
    /** 总页数（与 total + pageSize 二选一） */
    totalPages?: number
    /** 总条数 */
    total?: number
    /** 每页条数 */
    pageSize?: number
    /** 每页条数选项 */
    pageSizes?: number[]
    /** 自定义布局 */
    layout?: string
    /** 是否禁用 */
    disabled?: boolean
    /** 页码按钮背景色 */
    background?: boolean
    /** 只有一页时隐藏 */
    hideOnSinglePage?: boolean
    siblingCount?: number
    showFirstLast?: boolean
    showPageNumbers?: boolean
    variant?: NonNullable<PaginationVariantProps['variant']>
    size?: NonNullable<PaginationVariantProps['size']>
    class?: string
}

const props = withDefaults(defineProps<PaginationProps>(), {
    totalPages: undefined,
    total: undefined,
    pageSize: DEFAULT_PAGE_SIZE,
    pageSizes: () => [...DEFAULT_PAGE_SIZE_OPTIONS],
    layout: 'sizes, prev, pager, next, jumper, total',
    disabled: false,
    background: false,
    hideOnSinglePage: false,
    siblingCount: 1,
    showFirstLast: true,
    showPageNumbers: true,
    variant: 'default',
    size: 'default',
    class: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [page: number]
    'update:pageSize': [size: number]
    jump: []
}>()

// 计算总页数
const computedTotalPages = computed(() => {
    if (props.totalPages !== undefined) return props.totalPages
    if (props.total !== undefined && props.pageSize > 0) {
        return Math.max(1, Math.ceil(props.total / props.pageSize))
    }
    return 1
})

const safeCurrentPage = computed(() =>
    Math.min(Math.max(props.modelValue, FIRST_PAGE), Math.max(computedTotalPages.value, FIRST_PAGE))
)

// 解析布局
const layoutComponents = computed(() => {
    return props.layout.split(',').map(item => item.trim()).filter(Boolean)
})

// 跳转输入值
const jumpInput = ref<InstanceType<typeof Input>>()
const jumpValue = ref('')
const jumpRangeId = useId()
const jumpAttempted = ref(false)
const jumpPage = computed(() => {
    const value = jumpValue.value.trim()
    if (!/^\d+$/.test(value)) return undefined
    const page = Number(value)
    return page >= FIRST_PAGE && page <= computedTotalPages.value ? page : undefined
})
const jumpInvalid = computed(() => jumpAttempted.value && jumpPage.value === undefined)
const pageSizeMenuOpen = ref(false)

function range(start: number, end: number) {
    if (end < start) return []
    const length = end - start + 1
    return Array.from({ length }, (_, idx) => idx + start)
}

const paginationRange = computed(() => {
    if (computedTotalPages.value <= 0) return []

    const totalPageNumbers = props.siblingCount * 2 + FIRST_PAGES_COUNT + ELLIPSIS_COUNT * 2

    if (totalPageNumbers >= computedTotalPages.value) {
        return range(FIRST_PAGE, computedTotalPages.value)
    }

    const leftSiblingIndex = Math.max(safeCurrentPage.value - props.siblingCount, FIRST_PAGE)
    const rightSiblingIndex = Math.min(safeCurrentPage.value + props.siblingCount, computedTotalPages.value)

    const shouldShowLeftDots = leftSiblingIndex > MIN_PAGE_THRESHOLD
    const shouldShowRightDots = rightSiblingIndex < computedTotalPages.value - MIN_PAGE_THRESHOLD

    const lastPageIndex = computedTotalPages.value

    if (!shouldShowLeftDots && shouldShowRightDots) {
        const leftEndIndex = FIRST_PAGES_COUNT + 2 * props.siblingCount
        const leftRange = range(FIRST_PAGE, leftEndIndex)
        return [...leftRange, 'dots' as const, computedTotalPages.value]
    }

    if (shouldShowLeftDots && !shouldShowRightDots) {
        const rightEndIndex = FIRST_PAGES_COUNT + 2 * props.siblingCount
        const rightRange = range(computedTotalPages.value - rightEndIndex + 1, computedTotalPages.value)
        return [FIRST_PAGE, 'dots' as const, ...rightRange]
    }

    if (shouldShowLeftDots && shouldShowRightDots) {
        const middleRange = range(leftSiblingIndex, rightSiblingIndex)
        return [FIRST_PAGE, 'dots' as const, ...middleRange, 'dots' as const, lastPageIndex]
    }

    return range(FIRST_PAGE, computedTotalPages.value)
})

const navigation = ref<HTMLElement | null>(null)
const rtl = useElementRtl(navigation)
usePaginationFocus(navigation)

const navClasses = computed(() =>
    cn(
        paginationVariants({ variant: props.variant, size: props.size }),
        props.disabled && 'opacity-50 pointer-events-none',
        props.class,
    )
)

const PAGINATION_SIZE_TO_ICON: Record<NonNullable<PaginationVariantProps['size']>, IconSize> = {
    sm: 'sm',
    default: 'md',
    lg: 'lg',
}

const iconClasses = computed(() =>
    cn(iconSizeVariants({ size: PAGINATION_SIZE_TO_ICON[props.size] }), rtl.value && 'rotate-180')
)

const dotsSizeClasses = computed(() => {
    if (props.size === 'sm') return 'h-8 w-8'
    if (props.size === 'lg') return 'h-12 w-12'
    return 'h-10 w-10'
})

const firstButtonClasses = computed(() =>
    cn(
        paginationButtonVariants({ size: props.size, isActive: false }),
        props.background && 'bg-brutal-muted',
    )
)

const prevButtonClasses = computed(() =>
    cn(
        paginationButtonVariants({ size: props.size, isActive: false }),
        props.background && 'bg-brutal-muted',
    )
)

const nextButtonClasses = computed(() =>
    cn(
        paginationButtonVariants({ size: props.size, isActive: false }),
        props.background && 'bg-brutal-muted',
    )
)

const lastButtonClasses = computed(() =>
    cn(
        paginationButtonVariants({ size: props.size, isActive: false }),
        props.background && 'bg-brutal-muted',
    )
)

const dotsClasses = computed(() =>
    cn(
        'flex items-center justify-center font-black text-brutal-fg cursor-pointer',
        'hover:bg-brutal-muted transition-colors duration-150',
        FOCUS_RING_CLASSES,
        dotsSizeClasses.value,
    )
)

const pageButtonActiveClasses = computed(() =>
    cn(
        paginationButtonVariants({ size: props.size, isActive: true }),
    )
)

const pageButtonInactiveClasses = computed(() =>
    cn(
        paginationButtonVariants({ size: props.size, isActive: false }),
        props.background && 'bg-brutal-muted',
    )
)

// 是否隐藏（只有一页时）
const isHidden = computed(() => {
    return props.hideOnSinglePage && computedTotalPages.value <= 1
})
const showPageSizes = computed(() => !isHidden.value && layoutComponents.value.includes('sizes'))

watch([() => props.disabled, showPageSizes], ([disabled, visible]) => {
    if (disabled || !visible) pageSizeMenuOpen.value = false
})

function onPageChange(page: number) {
    if (page >= FIRST_PAGE && page <= computedTotalPages.value) {
        emit('update:modelValue', page)
    }
}

const requestedPageSizes: number[] = []

function clampCurrentPage() {
    if (props.modelValue > computedTotalPages.value) {
        emit('update:modelValue', computedTotalPages.value)
    }
}

watch(() => props.pageSize, (size) => {
    const index = requestedPageSizes.indexOf(size)
    if (index < 0) {
        requestedPageSizes.length = 0
        return
    }
    requestedPageSizes.splice(0, index + 1)
    if (props.totalPages === undefined) clampCurrentPage()
})

function onPageSizeChange(size: number) {
    if (props.disabled) return

    if (size > 0 && size !== props.pageSize) {
        if (!requestedPageSizes.includes(size)) requestedPageSizes.push(size)
    } else {
        requestedPageSizes.length = 0
    }
    emit('update:pageSize', size)
    if (props.totalPages !== undefined) clampCurrentPage()
}

const jump = useActionHandler('jump', () => emit('jump'))

function activateEllipsis(index: number) {
    if (jump.trigger()) return

    if (jumpInput.value) {
        jumpInput.value.focus()
        jumpInput.value.select()
        return
    }

    // 省略号两侧均为可见页码，沿当前页所在一侧的边界进入折叠区。
    const before = paginationRange.value[index - 1]
    const after = paginationRange.value[index + 1]
    if (typeof before === 'number' && typeof after === 'number') {
        onPageChange(before < safeCurrentPage.value ? after - 1 : before + 1)
    }
}

function updateJumpValue(value: string) {
    jumpValue.value = value
    jumpAttempted.value = false
}

function onJumpToPage(event: KeyboardEvent) {
    if (event.isComposing) return
    event.preventDefault()
    if (props.disabled || computedTotalPages.value < FIRST_PAGE) return

    jumpAttempted.value = true
    if (jumpPage.value === undefined) return

    onPageChange(jumpPage.value)
    updateJumpValue('')
}
</script>

<template>
    <nav
        v-if="!isHidden"
        ref="navigation"
        role="navigation"
        :aria-label="t('pagination.label')"
        :class="navClasses"
    >
        <!-- 总条数 -->
        <span
            v-if="layoutComponents.includes('total') && total !== undefined"
            class="text-sm font-medium text-brutal-fg"
        >
            {{ t('pagination.total', { total }) }}
        </span>

        <!-- 每页条数选择 -->
        <div
            v-if="showPageSizes"
            class="flex items-center gap-2"
        >
            <SelectRoot
                v-model:open="pageSizeMenuOpen"
                :model-value="String(pageSize)"
                :disabled="disabled"
                @update:model-value="onPageSizeChange(Number($event))"
            >
                <SelectTrigger
                    size="sm"
                    class="w-auto"
                    :aria-label="t('pagination.perPage')"
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem
                        v-for="sizeOption in pageSizes"
                        :key="sizeOption"
                        :value="String(sizeOption)"
                        :disabled="disabled"
                    >
                        {{ t('pagination.perPageOption', { size: sizeOption }) }}
                    </SelectItem>
                </SelectContent>
            </SelectRoot>
        </div>

        <!-- 第一页 -->
        <button
            v-if="showFirstLast && layoutComponents.includes('prev')"
            type="button"
            :class="firstButtonClasses"
            :disabled="safeCurrentPage <= FIRST_PAGE || disabled"
            :aria-label="t('pagination.firstPage')"
            @click="onPageChange(FIRST_PAGE)"
        >
            <ChevronsLeft :class="iconClasses" aria-hidden="true" />
        </button>

        <!-- 上一页 -->
        <button
            v-if="layoutComponents.includes('prev')"
            type="button"
            v-bind="pageStepAttrs"
            :class="prevButtonClasses"
            :disabled="safeCurrentPage <= FIRST_PAGE || disabled"
            :aria-label="t('pagination.previousPage')"
            @click="onPageChange(safeCurrentPage - 1)"
        >
            <ChevronLeft :class="iconClasses" aria-hidden="true" />
        </button>

        <!-- 页码 -->
        <template v-if="layoutComponents.includes('pager') && showPageNumbers">
            <template v-for="(pageNumber, index) in paginationRange" :key="pageNumber === 'dots' ? `dots-${index}` : pageNumber">
                <button
                    v-if="pageNumber === 'dots'"
                    type="button"
                    :class="dotsClasses"
                    :aria-label="t('pagination.jumpPages')"
                    :disabled="disabled"
                    @click="activateEllipsis(index)"
                >
                    •••
                </button>
                <button
                    v-else
                    type="button"
                    :class="safeCurrentPage === pageNumber ? pageButtonActiveClasses : pageButtonInactiveClasses"
                    :aria-label="t('pagination.page', { number: pageNumber })"
                    :aria-current="safeCurrentPage === pageNumber ? 'page' : undefined"
                    :disabled="disabled"
                    @click="onPageChange(pageNumber)"
                >
                    {{ pageNumber }}
                </button>
            </template>
        </template>

        <!-- 简洁页码显示 -->
        <span
            v-if="layoutComponents.includes('pager') && !showPageNumbers"
            class="px-4 font-black text-brutal-fg"
        >
            {{ safeCurrentPage }} / {{ computedTotalPages }}
        </span>

        <!-- 下一页 -->
        <button
            v-if="layoutComponents.includes('next')"
            type="button"
            v-bind="pageStepAttrs"
            :class="nextButtonClasses"
            :disabled="safeCurrentPage >= computedTotalPages || disabled"
            :aria-label="t('pagination.nextPage')"
            @click="onPageChange(safeCurrentPage + 1)"
        >
            <ChevronRight :class="iconClasses" aria-hidden="true" />
        </button>

        <!-- 最后一页 -->
        <button
            v-if="showFirstLast && layoutComponents.includes('next')"
            type="button"
            :class="lastButtonClasses"
            :disabled="safeCurrentPage >= computedTotalPages || disabled"
            :aria-label="t('pagination.lastPage')"
            @click="onPageChange(computedTotalPages)"
        >
            <ChevronsRight :class="iconClasses" aria-hidden="true" />
        </button>

        <!-- 跳转 -->
        <div
            v-if="layoutComponents.includes('jumper')"
            class="flex items-center gap-2"
        >
            <span class="whitespace-nowrap text-sm text-brutal-fg">{{ t('pagination.goto') }}</span>
            <Input
                ref="jumpInput"
                :model-value="jumpValue"
                size="sm"
                class="w-16 font-mono text-center"
                :disabled="disabled || computedTotalPages < FIRST_PAGE"
                :placeholder="''"
                :aria-label="t('pagination.jumpInputLabel')"
                :aria-describedby="jumpRangeId"
                :aria-invalid="jumpInvalid || undefined"
                inputmode="numeric"
                @update:model-value="updateJumpValue"
                @keydown.enter="onJumpToPage"
            />
            <span :id="jumpRangeId" class="sr-only">
                {{ computedTotalPages < FIRST_PAGE
                    ? t('pagination.jumpInputUnavailable')
                    : t('pagination.jumpInputRange', { min: FIRST_PAGE, max: computedTotalPages }) }}
            </span>
            <span
                v-if="t('pagination.pageClassifier')"
                class="whitespace-nowrap text-sm text-brutal-fg"
            >
                {{ t('pagination.pageClassifier') }}
            </span>
        </div>
    </nav>
</template>
