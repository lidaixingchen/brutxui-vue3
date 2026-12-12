import { cva } from 'class-variance-authority'

export const comboboxTriggerVariants = cva(
    [
        // 面板跟随触发器宽度，按压位移需在浮层测量前到位。
        'w-full justify-between font-semibold transition-colors',
    ],
    {
        variants: {
            hasValue: {
                true: '', // no-op: default state styling
                false: 'text-brutal-muted-foreground',
            },
        },
        defaultVariants: {
            hasValue: false,
        },
    },
)

export const comboboxContentVariants = cva(
    [
        'w-[var(--reka-popover-trigger-width)] p-0',
    ],
)

export const comboboxCheckboxVariants = cva(
    [
        'mr-2 flex h-4 w-4 items-center justify-center',
        'border-3 border-brutal',
    ],
    {
        variants: {
            selected: {
                true: 'bg-brutal-secondary text-brutal-secondary-foreground',
                false: 'bg-brutal-bg',
            },
        },
        defaultVariants: {
            selected: false,
        },
    },
)
