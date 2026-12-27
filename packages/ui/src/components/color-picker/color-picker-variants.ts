import { cva } from 'class-variance-authority'
import { brutalComboboxMovement, brutalFieldPressTarget } from '@/lib/brutal-interaction-variants'
import { clearableTriggerTransition } from '@/lib/clearable-trigger-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

// 调色区域展示真实颜色，边界与焦点使用系统配色。
export const colorPickerSampleClasses = 'forced-colors:forced-color-adjust-none forced-colors:border-[CanvasText]'
export const colorPickerTargetClasses = [
    colorPickerSampleClasses,
    FOCUS_RING_CLASSES,
    'forced-colors:[box-shadow:none] forced-colors:focus-visible:[box-shadow:none] forced-colors:focus-visible:outline-[Highlight]',
].join(' ')

export const colorPickerControlVariants = cva(
    '@container/color-control [contain-intrinsic-inline-size:var(--container-3xs)] group/color-picker relative w-full min-w-0 transition-transform duration-150 motion-reduce:transition-none',
    {
        variants: {
            disabled: {
                true: 'pointer-events-none',
                false: brutalComboboxMovement,
            },
        },
        defaultVariants: { disabled: false },
    }
)

export const colorPickerTriggerVariants = cva(
    [
        brutalFieldPressTarget,
        'flex w-full min-w-0 items-center gap-2 py-1.5 @max-3xs/color-control:gap-1',
        // 先收紧两侧留白，色块与操作区之间放不下八位十六进制色值时再分行。
        'grid-cols-[minmax(0,1fr)_auto] @max-[12rem]/color-control:px-1 @max-[11rem]/color-control:grid',
        'border-3 border-brutal rounded-brutal',
        'bg-brutal-bg text-brutal-fg',
        'shadow-brutal group-hover/color-picker:shadow-brutal-lg active:shadow-none group-hover/color-picker:active:shadow-none',
        clearableTriggerTransition,
        FOCUS_RING_CLASSES,
        'disabled:opacity-50 disabled:pointer-events-none',
    ],
    {
        variants: {
            size: {
                sm: 'min-h-9 px-3 text-sm @max-3xs/color-control:px-1',
                default: 'min-h-11 px-4 text-base @max-3xs/color-control:px-2',
                lg: 'min-h-14 px-5 text-lg @max-3xs/color-control:px-3',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
)

export const colorPickerSwatchVariants = cva(
    [
        'inline-flex items-center justify-center',
        'border-2 border-brutal',
        'cursor-pointer',
        colorPickerTargetClasses,
        'transition-transform duration-100 motion-reduce:transition-none',
        'hover:scale-110', /* 组件私有：特定缩放效果，不抽取 */
        'active:scale-95', /* 组件私有：特定缩放效果，不抽取 */
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100', /* 组件私有：禁用状态缩放重置，不抽取 */
    ],
    {
        variants: {
            size: {
                sm: 'w-5 h-5',
                default: 'w-6 h-6',
                lg: 'w-8 h-8',
            },
            selected: {
                true: [
                    'ring-2 ring-brutal-ring ring-offset-2 ring-offset-brutal-bg',
                    'after:size-1.5 after:bg-brutal-fg after:outline-2 after:outline-brutal-bg',
                    'forced-colors:after:bg-[CanvasText] forced-colors:after:outline-[Canvas]',
                ],
                // 保留 false 分支：defaultVariants 与消费方均显式传入 selected=false，
                // CVA 的变体类型由此 key 推导，移除会导致类型不匹配或解析异常
                false: '',
            },
        },
        defaultVariants: {
            size: 'default',
            selected: false,
        },
    }
)

export const colorPickerPanelVariants = cva(
    [
        '@container/color-picker flex min-h-0 max-w-full flex-col p-4',
        'max-h-[var(--reka-popover-content-available-height)] overflow-y-auto overscroll-contain scroll-py-2 scrollbar-brutal',
        'border-3 border-brutal rounded-brutal',
        'bg-brutal-bg',
        'shadow-brutal-lg',
    ],
    {
        variants: {
            swatches: {
                true: 'w-lg',
                false: 'w-72',
            },
        },
        defaultVariants: { swatches: true },
    }
)

export const colorPickerBodyVariants = cva(
    'grid shrink-0 grid-cols-1 gap-4',
    {
        variants: {
            swatches: {
                true: '@md/color-picker:grid-cols-2',
                false: '',
            },
        },
        defaultVariants: { swatches: true },
    }
)

export const colorPickerInputVariants = cva(
    [
        'w-full px-2 py-1 text-sm font-mono',
        'border-3 border-brutal rounded-brutal',
        'bg-brutal-bg text-brutal-fg',
        'shadow-brutal-sm',
        'transition-all duration-150 motion-reduce:transition-none',
        FOCUS_RING_CLASSES,
    ]
)
