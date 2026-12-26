import { cva } from 'class-variance-authority'
import { brutalComboboxMovement, brutalHoverLift, brutalPress, brutalPressTarget } from '@/lib/brutal-interaction-variants'
import { floatingContentAnimationClasses } from '@/lib/floating-animation-classes'
import { brutalFloatingSurfaceClasses } from '@/lib/floating-content-variants'
import { collectionItemVariants } from '@/lib/collection-item-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'
import { selectionTriggerInsets } from '@/lib/clearable-trigger-variants'

export const cascaderControlVariants = cva(
    ['group/cascader transition-transform duration-150 motion-reduce:transition-none'],
    {
        variants: {
            disabled: {
                false: [brutalComboboxMovement, 'focus-within:-translate-x-0.5 focus-within:-translate-y-0.5 data-[open]:-translate-x-0.5 data-[open]:-translate-y-0.5 data-[open]:transition-none'],
                true: 'cursor-not-allowed',
            },
        },
        defaultVariants: { disabled: false },
    },
)

export const cascaderControlTriggerVariants = cva(
    [
        selectionTriggerInsets,
        'min-w-0 gap-1 after:hidden',
        'py-0 hover:translate-x-0 hover:translate-y-0 focus:translate-x-0 focus:translate-y-0 active:translate-x-0 active:translate-y-0 motion-reduce:transition-none',
    ],
    {
        variants: {
            disabled: {
                false: 'group-has-[button:hover]/cascader:shadow-brutal-lg group-focus-within/cascader:shadow-brutal-lg group-data-[open]/cascader:shadow-brutal-lg group-has-[[role=combobox]:active]/cascader:shadow-none',
                true: '',
            },
        },
        defaultVariants: { disabled: false },
    },
)

export const cascaderTriggerVariants = cva(
    [
        'flex w-full items-center justify-between px-4 py-2',
        'bg-brutal-bg text-brutal-fg border-3 border-brutal rounded-brutal',
        'font-bold placeholder:text-brutal-placeholder',
        'shadow-brutal',
        'transition-all duration-150 motion-reduce:transition-none',
        brutalHoverLift,
        FOCUS_RING_CLASSES,
        'focus:shadow-brutal-lg focus:-translate-x-0.5 focus:-translate-y-0.5',
        brutalPress,
        brutalPressTarget,
        'disabled:cursor-not-allowed disabled:opacity-50',
        'aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:shadow-none aria-disabled:hover:translate-x-0 aria-disabled:hover:translate-y-0 aria-disabled:active:translate-x-0 aria-disabled:active:translate-y-0 aria-disabled:active:shadow-none',
        '[&>span:first-child]:line-clamp-1',
    ],
    {
        variants: {
            size: {
                sm: 'h-9 text-xs',
                default: 'h-11 text-sm',
                lg: 'h-14 text-base',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
)

export const cascaderContentVariants = cva(
    [
        'group/cascader-panel relative z-dropdown flex flex-col overflow-hidden',
        ...brutalFloatingSurfaceClasses,
        ...floatingContentAnimationClasses,
    ]
)

export const cascaderItemVariants = cva(
    [
        collectionItemVariants({ variant: 'default' }),
        'flex w-full shrink-0 cursor-pointer items-center justify-between gap-1 select-none rounded-brutal border-3 border-transparent px-2 py-2 text-sm font-semibold',
        '@max-[8rem]/cascader-column:px-1 group-data-[side=top]/cascader-panel:first:mt-auto',
    ],
    {
        variants: {
            active: { true: '', false: '' },
            selected: { true: '', false: '' },
            trail: { true: '', false: '' },
        },
        defaultVariants: {
            active: false,
            selected: false,
            trail: false,
        },
    },
)

export const cascaderSelectionIndicatorVariants = cva(
    'flex h-4 w-4 shrink-0 items-center justify-center',
)

export const cascaderPathIndicatorVariants = cva(
    [
        'h-4 w-4 shrink-0 stroke-3 transition-transform duration-150 motion-reduce:transition-none',
        'data-[active-path]:rotate-90 data-[selected-trail]:rotate-90',
    ],
    {
        variants: { rtl: { true: 'rotate-180' } },
    },
)
