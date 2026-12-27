import { cva } from 'class-variance-authority';
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'

export const counterVariants = cva(
    [
        'inline-flex items-baseline tabular-nums',
        'font-mono font-bold tracking-normal',
        'max-w-full min-w-0',
        '[--brutal-counter-color-weight:35%]',
    ],
    {
        variants: {
            variant: {
                default: 'text-brutal-fg',
                primary: 'text-[color-mix(in_srgb,var(--brutal-primary)_var(--brutal-counter-color-weight),var(--brutal-fg))]',
                accent: 'text-[color-mix(in_srgb,var(--brutal-accent)_var(--brutal-counter-color-weight),var(--brutal-fg))]',
                success: 'text-[color-mix(in_srgb,var(--brutal-success)_var(--brutal-counter-color-weight),var(--brutal-fg))]',
                danger: brutalDestructiveTextClasses,
            },
            size: {
                sm: 'text-2xl',
                md: 'text-4xl',
                lg: 'text-6xl',
                xl: 'text-8xl',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'md',
        },
    }
);
