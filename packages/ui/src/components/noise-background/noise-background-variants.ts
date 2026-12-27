import { cva } from 'class-variance-authority'

export const noiseBackgroundVariants = cva(
    [
        'relative isolate min-w-0',
    ],
    {
        variants: {
            rounded: {
                none: 'rounded-none',
                default: 'rounded-brutal',
                lg: 'rounded-brutal',
                full: 'rounded-full',
            },
        },
        defaultVariants: {
            rounded: 'none',
        },
    }
)
