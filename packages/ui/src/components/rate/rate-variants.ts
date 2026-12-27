import { cva } from 'class-variance-authority'

const regularGap = '[--rate-gap:calc(var(--spacing)*1.5)]'

export const rateContainerVariants = cva(
    'inline-flex max-w-full flex-wrap items-center gap-[var(--rate-gap)] select-none',
    {
        variants: {
            size: {
                sm: '[--rate-gap:var(--spacing)]',
                md: regularGap,
                lg: regularGap,
            },
        },
    },
)

export const rateCellVariants = cva(
    [
        'group/rating relative inline-block min-h-6 min-w-6',
        // 扣除间距后平分可用宽度，达到最小点击尺寸时允许换行。
        'max-w-[calc((100%+var(--rate-gap))/var(--rate-count)-var(--rate-gap))]',
    ],
    {
        variants: {
            size: {
                sm: 'size-6',
                md: 'h-7 w-7',
                lg: 'h-9 w-9',
            },
            interactive: { true: 'cursor-pointer' },
        },
    },
)

export const rateIconVariants = cva(
    'pointer-events-none absolute inset-0 m-auto block aspect-square w-full transition-[scale,translate] duration-150 motion-reduce:transition-none',
    {
        variants: {
            interactive: { true: 'group-active/rating:scale-90 group-active/rating:translate-y-0' },
            preview: { true: 'scale-115 -translate-y-0.5' },
            stamped: { true: 'animate-brutal-stamp' },
        },
    }
)

export const rateGlyphVariants = cva(
    'aspect-square h-full w-auto shrink-0 forced-colors:forced-color-adjust-none',
    {
        variants: {
            selected: {
                true: 'fill-brutal-accent stroke-brutal-fg stroke-[2px] forced-colors:fill-[Highlight] forced-colors:stroke-[ButtonText]',
                false: 'fill-brutal-muted stroke-brutal-muted-foreground stroke-[1.5px] forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]',
            },
            custom: { true: 'max-w-none p-px [&>*]:[vector-effect:non-scaling-stroke]' },
        },
    }
)
