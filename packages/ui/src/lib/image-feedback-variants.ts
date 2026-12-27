import { cva } from 'class-variance-authority'

export const imageFeedbackLabelVariants = cva([
    'brutx-image-feedback-label border-2 border-brutal px-2 py-1 text-center text-sm font-black',
], {
    variants: {
        state: {
            loading: 'bg-brutal-bg text-brutal-fg shadow-brutal-sm',
            error: 'bg-brutal-status-error text-brutal-status-error-foreground shadow-brutal-destructive',
        },
    },
})

export const imageFeedbackIconVariants = cva('brutx-image-feedback-icon stroke-[2.5]', {
    variants: {
        state: {
            loading: 'motion-safe:animate-spin',
            error: '',
        },
    },
})
