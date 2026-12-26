import { cva } from 'class-variance-authority'
import { brutalComboboxMovement, brutalHoverLift, brutalPress } from '@/lib/brutal-interaction-variants'
import { floatingContentAnimationClasses } from '@/lib/floating-animation-classes'
import { brutalFloatingSurfaceClasses } from '@/lib/floating-content-variants'
import { collectionItemVariants } from '@/lib/collection-item-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const selectControlVariants = cva('relative flex w-full min-w-0 items-center gap-x-1 group/select', {
    variants: {
        open: {
            true: '',
            false: [brutalComboboxMovement, 'focus-within:-translate-x-0.5 focus-within:-translate-y-0.5'],
        },
    },
})

export const selectControlTriggerClasses = [
    'min-w-0 gap-1 py-0 hover:translate-x-0 hover:translate-y-0 focus:translate-x-0 focus:translate-y-0 active:translate-x-0 active:translate-y-0',
    'group-hover/select:shadow-brutal-lg group-focus-within/select:shadow-brutal-lg group-has-[[role=combobox]:active]/select:shadow-none',
    '[&>span]:min-w-0 [&>span]:text-start',
].join(' ')

export const selectTriggerVariants = cva(
    [
        'relative isolate flex w-full items-center justify-between px-4 py-2',
        'bg-brutal-bg text-brutal-fg border-3 border-brutal rounded-brutal',
        'font-bold placeholder:text-brutal-placeholder',
        'shadow-brutal',
        // 浮层根据触发器边界定位。位移与投影同步到位，避免动画中的小数坐标反复改变测量宽度。
        'transition-colors duration-150 motion-reduce:transition-none',
        brutalHoverLift,
        FOCUS_RING_CLASSES,
        'focus:shadow-brutal-lg focus:-translate-x-0.5 focus:-translate-y-0.5',
        // 从展开到关闭动画结束，浮层沿触发器的布局边界定位。
        'data-[state=open]:translate-x-0 data-[state=open]:translate-y-0',
        brutalPress,
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none disabled:hover:translate-x-0 disabled:hover:translate-y-0',
        '[&>span]:line-clamp-1',
    ],
    {
        variants: {
            size: {
                sm: 'h-9',
                default: 'h-11',
                lg: 'h-14',
            },
            variant: {
                default: '',
                error: 'border-brutal-destructive focus-visible:ring-brutal-destructive',
                success: 'border-brutal-success focus-visible:ring-brutal-success',
            },
        },
        defaultVariants: {
            size: 'default',
            variant: 'default',
        },
    }
)

export const selectContentVariants = cva(
    [
        'relative z-dropdown max-h-96 min-w-[8rem] overflow-hidden',
        ...brutalFloatingSurfaceClasses,
        ...floatingContentAnimationClasses,
    ]
)

export const selectContentPositionVariants = cva('', {
    variants: {
        position: {
            popper: [
                'max-w-[var(--reka-select-content-available-width)]',
                'min-w-[min(var(--reka-select-trigger-width),var(--reka-select-content-available-width))]',
                'max-h-[min(var(--reka-select-content-available-height),calc(var(--spacing)*96))]',
            ],
            'item-aligned': '',
        },
    },
})

export const selectViewportPositionVariants = cva('', {
    variants: {
        position: {
            popper: [
                'max-w-[var(--reka-select-content-available-width)]',
                'max-h-[var(--reka-select-content-available-height)]',
            ],
            'item-aligned': '',
        },
    },
})

export const selectItemVariants = cva(
    [
        'relative flex w-full cursor-pointer select-none items-center py-2 pl-8 pr-3',
        // Reka 管理选项导航，共享行样式读取其高亮与真实可见焦点状态
        'font-bold',
    ],
    {
        variants: {
            variant: {
                default: collectionItemVariants(),
                primary: collectionItemVariants({ variant: 'primary' }),
                secondary: collectionItemVariants({ variant: 'secondary' }),
            },
        },
        defaultVariants: {
            variant: 'default',
        },
    }
)
