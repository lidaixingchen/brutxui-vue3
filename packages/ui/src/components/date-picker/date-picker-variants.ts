import { cva } from 'class-variance-authority'
import { brutalControlMovement, brutalHoverLiftNoX, brutalFieldPress, brutalFieldPressTarget, brutalSelectionContrast, brutalSurfacePress } from '@/lib/brutal-interaction-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'
import { clearableIconControlClasses, clearableTriggerClasses } from '@/lib/clearable-trigger-variants'
import { brutalDestructiveHoverTextClasses } from '@/lib/semantic-text-variants'

export const datePickerControlVariants = cva(
    [
        clearableIconControlClasses,
        '@container/date-picker [contain-intrinsic-inline-size:var(--container-3xs)]',
        'group/date-picker gap-y-1 transition-transform duration-150 motion-reduce:transition-none',
    ],
    {
        variants: {
            interactive: { true: brutalControlMovement },
            disabled: { true: 'pointer-events-none' },
        },
    },
)

// 窄栏让图标和清除按钮共用首行，第二行的读数可以使用整个内容宽度。
export const datePickerControlTriggerVariants = cva([
    clearableTriggerClasses,
    'self-stretch gap-1 @max-3xs/date-picker:px-2',
    'hover:translate-x-0 hover:translate-y-0 active:translate-x-0 active:translate-y-0',
    'motion-reduce:transition-none',
], {
    variants: {
        interactive: {
            true: 'group-hover/date-picker:shadow-brutal-lg group-active/date-picker:shadow-none',
            false: 'cursor-default hover:shadow-brutal active:shadow-brutal',
        },
        clearable: {
            true: '@max-[11rem]/date-picker:row-end-3 @max-[11rem]/date-picker:grid-rows-subgrid @max-[11rem]/date-picker:py-1',
        },
    },
})

export const datePickerLeadingIconVariants = cva('me-1 stroke-3 opacity-70 @max-3xs/date-picker:hidden', {
    variants: {
        clearable: { true: '@max-[11rem]/date-picker:col-start-1 @max-[11rem]/date-picker:row-start-1 @max-[11rem]/date-picker:block' },
    },
})

const datePickerTextClasses = 'col-start-2 min-w-0 text-start font-mono text-sm'
export const datePickerValueVariants = cva([datePickerTextClasses, 'whitespace-normal wrap-anywhere'], {
    variants: {
        clearable: { true: '@max-[11rem]/date-picker:row-start-2 @max-[11rem]/date-picker:col-span-full' },
    },
})
export const datePickerPlaceholderClasses = `${datePickerTextClasses} truncate`

export const datePickerClearButtonClasses = [
    '@max-[11rem]/date-picker:mt-[calc(var(--brutal-border-width)+--spacing(1))]',
    brutalDestructiveHoverTextClasses,
].join(' ')

export const datePickerTriggerVariants = cva(
    [
        'flex items-center justify-between gap-2 w-full',
        'border-3 border-brutal rounded-brutal',
        'bg-brutal-bg text-brutal-fg',
        'shadow-brutal',
        'transition-all duration-150 motion-reduce:transition-none',
        brutalHoverLiftNoX,
        brutalFieldPress,
        brutalFieldPressTarget,
        FOCUS_RING_CLASSES,
        'disabled:opacity-50 disabled:pointer-events-none',
    ],
    {
        variants: {
            size: {
                sm: 'h-9 px-3 text-sm',
                default: 'h-11 px-4 text-base',
                lg: 'h-14 px-5 text-lg',
            },
            variant: {
                default: '', // no-op: default border style (base classes)
                error: 'border-brutal-destructive',
                success: 'border-brutal-success',
            },
        },
        defaultVariants: {
            size: 'default',
            variant: 'default',
        },
    }
)

export const datePickerMultilineTriggerVariants = cva('h-auto min-w-0', {
    variants: {
        compact: { true: 'py-1', false: 'py-2' },
        size: {
            sm: 'min-h-9',
            default: 'min-h-11',
            lg: 'min-h-14',
        },
    },
    defaultVariants: { size: 'default', compact: false },
})

export const datePickerContentVariants = cva('group/date-popover w-auto p-0 border-none shadow-none bg-transparent', {
    variants: {
        withCalendar: { true: 'overflow-visible' },
    },
})

export const datePickerPanelVariants = cva([
    'flex flex-col sm:flex-row max-w-[100vw] overflow-x-auto',
    'border-3 border-brutal rounded-brutal',
    'bg-brutal-bg',
    'shadow-brutal-lg',
])

export const datePickerShortcutListVariants = cva([
    'flex min-h-0 gap-1 overflow-x-auto overflow-y-hidden p-2',
    'sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto',
])

export const datePickerShortcutSidebarVariants = cva([
    'flex w-full min-w-0 shrink-0 flex-col border-b-3 border-brutal',
    'sm:w-auto sm:min-h-0 sm:min-w-[8rem] sm:max-w-48 sm:border-b-0 sm:border-e-3',
])

export const datePickerCalendarColumnClasses = 'flex min-h-0 min-w-0 flex-1 flex-col'

export const datePickerCalendarClasses = [
    'brutx-calendar min-h-28 flex-1 overflow-y-auto bg-brutal-bg text-brutal-fg',
    'p-2 sm:p-3 group-data-[brutx-calendar-compact]/date-popover:py-1',
].join(' ')

export const datePickerCalendarPanelVariants = cva([
    datePickerPanelVariants(),
    'max-h-[calc(var(--reka-popover-content-available-height)-var(--brutx-calendar-popper-gutter,0px))] min-h-0 overflow-y-auto',
])

export const datePickerGridCellVariants = cva([
    'flex h-10 w-full items-center justify-center border-3 text-xs font-bold tracking-tight',
    'transition-[transform,box-shadow,background-color,color] duration-100 motion-reduce:transition-none',
    brutalSelectionContrast,
], {
    variants: {
        selected: {
            true: 'border-brutal bg-brutal-primary text-brutal-primary-foreground shadow-brutal-sm font-black',
            false: 'border-brutal-fg/20',
        },
        disabled: {
            true: 'cursor-not-allowed opacity-40',
            false: [
                'cursor-pointer hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-black hover:shadow-brutal-sm hover:border-brutal',
                brutalSurfacePress,
            ],
        },
        month: { true: 'uppercase' },
    },
})

export const datePickerShortcutVariants = cva(
    [
        'h-auto min-h-9 w-auto max-w-full shrink-0 justify-start whitespace-normal wrap-anywhere px-3 py-1.5 text-start font-semibold tracking-normal',
        'sm:w-full text-brutal-fg',
        'transition-colors duration-100 motion-reduce:transition-none',
        brutalSelectionContrast,
    ],
    {
        variants: {
            active: {
                true: 'border-brutal bg-brutal-primary text-brutal-primary-foreground hover:bg-brutal-primary hover:text-brutal-primary-foreground',
                false: '',
            },
        },
        defaultVariants: { active: false },
    },
)

export const datePickerFooterVariants = cva([
    'flex shrink-0 flex-wrap items-center justify-end gap-2 px-2 py-3',
    'group-data-[brutx-calendar-compact]/date-popover:py-1',
    '[&>button]:px-2',
    'border-t-3 border-brutal',
])

export const timePickerPanelVariants = cva(
    ['max-w-full items-center gap-1 p-2 border-brutal'],
    {
        variants: {
            embedded: {
                true: 'flex border-t-3',
                false: 'inline-flex border-3 rounded-brutal bg-brutal-bg shadow-brutal-lg',
            },
        },
        defaultVariants: {
            embedded: false,
        },
    }
)

export const timePickerTriggerVariants = cva([
    'inline-flex items-center w-12 max-w-full px-0 ps-0.5 justify-center gap-0 font-mono text-sm rounded-brutal shadow-brutal-sm',
    // 两位数字优先占用自然宽度，箭头随单列可用空间收缩。
    '[&>span]:shrink-0 [&>div]:min-w-0',
    'hover:shadow-brutal',
])
