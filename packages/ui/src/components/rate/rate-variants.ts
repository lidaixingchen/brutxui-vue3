import { cva } from 'class-variance-authority'

export const rateIconVariants = cva(
    'pointer-events-none relative block size-full transition-[scale,translate] duration-150 motion-reduce:transition-none',
    {
        variants: {
            interactive: { true: 'group-active/rating:scale-90 group-active/rating:translate-y-0' },
            preview: { true: 'scale-115 -translate-y-0.5' },
            stamped: { true: 'animate-brutal-stamp' },
        },
    }
)

export const rateGlyphVariants = cva(
    'shrink-0 forced-colors:forced-color-adjust-none',
    {
        variants: {
            selected: {
                true: 'fill-brutal-accent stroke-brutal-fg stroke-[2px] forced-colors:fill-[Highlight] forced-colors:stroke-[ButtonText]',
                false: 'fill-brutal-muted stroke-brutal-muted-foreground stroke-[1.5px] forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]',
            },
            custom: { true: 'p-px [&>*]:[vector-effect:non-scaling-stroke]' },
        },
    }
)
