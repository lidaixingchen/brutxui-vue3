import { cva } from 'class-variance-authority'
import { brutalFieldPressTarget } from '@/lib/brutal-interaction-variants'
import { searchablePopoverClasses } from '@/lib/floating-content-variants'

export const comboboxTriggerVariants = cva(
    [
        // 面板跟随触发器宽度，按压位移需在浮层测量前到位。
        'w-full justify-between font-semibold transition-colors hover:translate-x-0 active:translate-x-0',
        brutalFieldPressTarget,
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
        ...searchablePopoverClasses,
        '[&_[data-slot=command-input]]:max-h-(--brutx-search-half)',
        '[&_[data-slot=command-item]]:py-[max(var(--brutx-search-row-py),var(--brutx-search-gap))]',
    ],
)

export const comboboxCheckboxVariants = cva(
    [
        'flex size-4 shrink-0 items-center justify-center',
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
