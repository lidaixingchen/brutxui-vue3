import { cva } from 'class-variance-authority'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'

export const statisticVariants = cva(
    'inline-flex max-w-full min-w-0 flex-col text-brutal-fg',
    {
        variants: {
            variant: {
                default: '',
                card: 'border-3 border-brutal bg-brutal-bg shadow-brutal p-4 rounded-brutal',
                bordered: 'border-3 border-brutal bg-brutal-bg p-4 rounded-brutal',
                subtle: 'border-3 border-brutal bg-brutal-primary-subtle shadow-brutal p-4 rounded-brutal',
            },
        },
        defaultVariants: {
            variant: 'default',
        },
    }
)

export const statisticTitleVariants = cva(
    'font-bold tracking-wider uppercase text-brutal-muted-foreground wrap-anywhere',
    {
        variants: {
            size: {
                sm: 'text-xs mb-0.5',
                default: 'text-sm mb-1',
                lg: 'text-base mb-1.5',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
)

export const statisticContentVariants = cva(
    'statistic-content flex w-full min-w-0 items-baseline gap-1 font-bold',
    {
        variants: {
            size: {
                sm: 'text-lg',
                default: 'text-2xl',
                lg: 'text-4xl',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
)

export const statisticValueVariants = cva(
    'font-mono font-bold tracking-normal tabular-nums text-brutal-fg',
    {
        variants: {
            size: {
                sm: 'text-2xl',
                default: 'text-3xl sm:text-4xl',
                lg: 'text-4xl sm:text-5xl',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
)

export const statisticTrendVariants = cva(
    'statistic-trend inline-flex min-w-0 max-w-1/4 shrink-0 items-center self-center gap-0.5 font-bold wrap-anywhere',
    {
        variants: {
            trend: {
                up: '[--brutal-counter-color-weight:35%] text-[color-mix(in_srgb,var(--brutal-success)_var(--brutal-counter-color-weight),var(--brutal-fg))]',
                down: brutalDestructiveTextClasses,
            },
            size: {
                sm: 'text-xs',
                default: 'text-sm',
                lg: 'text-base',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
)
