import { cva } from 'class-variance-authority'

export const sketchyChartVariants = cva(
    [
        'min-w-0 wrap-anywhere',
        'border-3 border-brutal',
        'rounded-brutal shadow-brutal-sm',
        'bg-brutal-bg',
        'p-4',
    ]
)
