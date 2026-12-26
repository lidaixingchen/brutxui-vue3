import { cva, type VariantProps } from 'class-variance-authority'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

const sliderTrackSizeVariants = {
    sm: '[--slider-thickness:0.75rem]',
    default: '[--slider-thickness:1.25rem]',
    lg: '[--slider-thickness:1.75rem]',
}

const compactThumb = '[--slider-thumb-size:calc(var(--spacing)*6)]'
const sliderThumbSizes = {
    sm: compactThumb,
    default: compactThumb,
    lg: '[--slider-thumb-size:calc(var(--spacing)*8)]',
}

export const sliderRootVariants = cva(
    [
        'relative flex touch-none select-none items-center',
        '[--slider-cross-size:calc(var(--slider-thumb-size)+var(--spacing)*2)]',
        'data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed',
    ],
    {
        variants: {
            size: sliderThumbSizes,
            orientation: {
                horizontal: 'w-full min-h-[var(--slider-cross-size)]',
                vertical: 'h-full w-fit min-w-[var(--slider-cross-size)] flex-col justify-center',
            },
        },
        defaultVariants: {
            size: 'default',
            orientation: 'horizontal',
        },
    }
)

export const sliderTrackVariants = cva(
    [
        'relative grow overflow-visible rounded-brutal',
        'border-3 border-brutal bg-brutal-bg',
        // 轨道底槽内嵌凹槽：滑块深陷导轨内部的机械物理关系
        'shadow-brutal-inset',
    ],
    {
        variants: {
            size: sliderTrackSizeVariants,
            orientation: {
                horizontal: 'w-full h-[var(--slider-thickness,1.25rem)]',
                vertical: 'h-full w-[var(--slider-thickness,1.25rem)]',
            },
        },
        defaultVariants: {
            size: 'default',
            orientation: 'horizontal',
        },
    }
)

export const sliderThumbVariants = cva(
    [
        'flex size-[var(--slider-thumb-size)] items-center justify-center rounded-brutal',
        'border-3 border-brutal',
        'shadow-brutal-sm',
        'transition-colors duration-150 motion-reduce:transition-none',
        FOCUS_RING_CLASSES,
        'data-[disabled]:pointer-events-none',
        'hover:border-brutal-muted-foreground active:border-brutal-primary',
        'cursor-grab active:cursor-grabbing', /* 组件私有：拖拽抓取状态语义，不抽取 */
    ],
    {
        variants: {
            size: sliderThumbSizes,
            variant: {
                default: 'bg-brutal-accent text-brutal-accent-foreground',
                primary: 'bg-brutal-primary text-brutal-primary-foreground',
                secondary: 'bg-brutal-secondary text-brutal-secondary-foreground',
                accent: 'bg-brutal-accent text-brutal-accent-foreground',
                success: 'bg-brutal-success text-brutal-success-foreground',
            },
        },
        defaultVariants: {
            size: 'default',
            variant: 'default',
        },
    }
)

export const sliderThumbNotchVariants = cva(
    'pointer-events-none rounded-brutal bg-current forced-colors:forced-color-adjust-none forced-colors:bg-[ButtonText]',
    {
        variants: {
            orientation: {
                horizontal: 'w-0.5',
                vertical: 'h-0.5',
            },
            size: {
                sm: '',
                default: '',
                lg: '',
            },
        },
        compoundVariants: [
            { orientation: 'horizontal', size: 'sm', class: 'h-2' },
            { orientation: 'horizontal', size: 'default', class: 'h-3' },
            { orientation: 'horizontal', size: 'lg', class: 'h-4' },
            { orientation: 'vertical', size: 'sm', class: 'w-2' },
            { orientation: 'vertical', size: 'default', class: 'w-3' },
            { orientation: 'vertical', size: 'lg', class: 'w-4' },
        ],
        defaultVariants: {
            orientation: 'horizontal',
            size: 'default',
        },
    }
)

export type SliderThumbNotchVariantProps = VariantProps<typeof sliderThumbNotchVariants>

export const sliderRangeVariants = cva(
    [
        'absolute forced-colors:forced-color-adjust-none forced-colors:bg-[Highlight]',
    ],
    {
        variants: {
            variant: {
                default: 'bg-brutal-secondary',
                primary: 'bg-brutal-primary',
                secondary: 'bg-brutal-secondary',
                accent: 'bg-brutal-accent',
                success: 'bg-brutal-success',
            },
            orientation: {
                horizontal: 'h-full',
                vertical: 'w-full',
            },
        },
        defaultVariants: {
            variant: 'default',
            orientation: 'horizontal',
        },
    }
)

export const sliderMarkVariants = cva(
    [
        'absolute pointer-events-none',
        'forced-colors:forced-color-adjust-none forced-colors:bg-[CanvasText] forced-colors:outline forced-colors:outline-[Canvas]',
    ],
    {
        variants: {
            variant: {
                track: 'bg-brutal-fg',
                default: 'bg-brutal-secondary-foreground',
                primary: 'bg-brutal-primary-foreground',
                secondary: 'bg-brutal-secondary-foreground',
                accent: 'bg-brutal-accent-foreground',
                success: 'bg-brutal-success-foreground',
            },
            orientation: {
                horizontal: 'w-0.5 h-2',
                vertical: 'h-0.5 w-2',
            },
        },
        defaultVariants: {
            orientation: 'horizontal',
            variant: 'track',
        },
    }
)

export const sliderTooltipVariants = cva(
    [
        'fixed inset-auto m-0 pointer-events-none z-tooltip w-max',
        'px-2 py-1 text-xs font-bold',
        'bg-brutal-fg text-brutal-bg',
        'border-3 border-brutal rounded-brutal',
        'shadow-brutal-sm max-w-[calc(100vw-2rem)] wrap-anywhere',
    ]
)
