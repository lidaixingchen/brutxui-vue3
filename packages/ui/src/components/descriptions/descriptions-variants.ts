import { cva } from 'class-variance-authority'

export const descriptionsFrameVariants = cva(
    '@container/descriptions min-w-0 [contain-intrinsic-inline-size:var(--container-2xl)]',
    {
        variants: {
            border: {
                true: 'overflow-hidden rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal',
            },
            size: {
                sm: 'text-sm',
                default: 'text-base',
                lg: 'text-lg',
            },
        },
    },
)

export const descriptionsListVariants = cva('m-0 flex min-w-0 flex-wrap gap-(--descriptions-gap)', {
    variants: {
        border: {
            true: [
                '[--descriptions-gap:var(--brutal-border-width)] bg-[var(--brutal-border-color)]',
                'forced-colors:forced-color-adjust-none forced-colors:bg-[CanvasText]',
            ],
            false: '[--descriptions-gap:--spacing(4)]',
        },
        direction: {
            horizontal: '[--descriptions-min:var(--container-2xs)]',
            vertical: '[--descriptions-min:var(--container-3xs)]',
        },
    },
})

export const descriptionItemVariants = cva(
    'description-item @container/description flex min-w-0 max-w-full shrink-0 wrap-anywhere text-brutal-fg',
    {
        variants: {
            border: {
                true: 'bg-brutal-bg forced-colors:forced-color-adjust-auto',
                false: 'gap-y-1',
            },
            direction: {
                horizontal: 'flex-wrap',
                vertical: 'flex-col',
            },
        },
    },
)

export const descriptionLabelVariants = cva('flex min-w-0 items-center font-bold', {
    variants: {
        border: {
            true: 'border-brutal bg-brutal-muted bg-pattern-dots px-3 py-2 text-brutal-fg',
            false: 'text-sm text-brutal-muted-foreground',
        },
        direction: {
            horizontal: 'w-32 min-w-16 max-w-1/2 shrink-0 @max-3xs/description:min-w-full',
            vertical: '',
        },
    },
    compoundVariants: [
        { direction: 'horizontal', border: false, class: 'pe-2' },
        { direction: 'horizontal', border: true, class: 'border-e-3 @max-3xs/description:border-e-0 @max-3xs/description:border-b-3' },
        { direction: 'vertical', border: true, class: 'border-b-3' },
    ],
})

export const descriptionValueVariants = cva('m-0 flex min-w-0 flex-1 flex-wrap items-center', {
    variants: {
        border: { true: 'px-3 py-2' },
        direction: { horizontal: '@max-3xs/description:basis-full', vertical: '' },
    },
})
