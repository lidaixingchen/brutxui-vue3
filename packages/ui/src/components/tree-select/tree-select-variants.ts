import { cva } from 'class-variance-authority'
import { brutalHoverLiftSmNoX } from '@/lib/brutal-interaction-variants'
import { collectionItemVariants } from '@/lib/collection-item-variants'
import { treeNodeBaseClasses } from '@/lib/tree-variants'
import { searchablePopoverClasses } from '@/lib/floating-content-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'
import { selectionTriggerInsets } from '@/lib/clearable-trigger-variants'

export const treeSelectControlVariants = cva(
    ['group/tree-select transition-transform duration-150 motion-reduce:transition-none'],
    {
        variants: {
            disabled: {
                false: 'hover:has-[button:hover]:-translate-y-0.5',
                true: 'cursor-not-allowed',
            },
        },
        defaultVariants: { disabled: false },
    },
)

export const treeSelectControlTriggerVariants = cva(
    [selectionTriggerInsets, 'relative isolate min-w-0 gap-1 hover:translate-y-0 motion-reduce:transition-none'],
    {
        variants: {
            disabled: {
                false: 'group-has-[button:hover]/tree-select:shadow-brutal',
                true: '',
            },
        },
        defaultVariants: { disabled: false },
    },
)

export const treeSelectTriggerVariants = cva(
    [
        'flex items-center justify-between w-full',
        'border-3 border-brutal rounded-brutal',
        'bg-brutal-bg text-brutal-fg font-semibold',
        'shadow-brutal',
        'transition-all duration-150 motion-reduce:transition-none',
        brutalHoverLiftSmNoX,
        FOCUS_RING_CLASSES,
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:translate-y-0',
    ],
    {
        variants: {
            size: {
                sm: 'h-9 px-3 text-sm [--selection-padding:--spacing(3)]',
                default: 'h-11 px-4 text-base',
                lg: 'h-14 px-5 text-lg [--selection-padding:--spacing(5)]',
            },
            disabled: {
                true: 'opacity-50 cursor-not-allowed shadow-none hover:shadow-none hover:translate-y-0 active:translate-x-0 active:translate-y-0 active:shadow-none',
                false: '',
            },
        },
        defaultVariants: {
            size: 'default',
            disabled: false,
        },
    }
)

export const treeSelectContentVariants = cva(searchablePopoverClasses)

export const treeSelectNodeVariants = cva(
    [
        ...treeNodeBaseClasses,
        'py-[clamp(var(--brutx-search-row-py,--spacing(1)),var(--brutx-search-gap,--spacing(1.5)),--spacing(1.5))]',
    ],
    {
        variants: {
            variant: {
                default: collectionItemVariants({ variant: 'default' }),
                primary: collectionItemVariants({ variant: 'primary' }),
                secondary: collectionItemVariants({ variant: 'secondary' }),
            },
        },
        defaultVariants: {
            variant: 'default',
        },
    }
)
