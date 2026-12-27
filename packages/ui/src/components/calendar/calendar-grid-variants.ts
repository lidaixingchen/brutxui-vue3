import { cva } from 'class-variance-authority'
import { brutalSelectionContrast, brutalSurfacePress } from '@/lib/brutal-interaction-variants'

export const calendarGridCellVariants = cva([
    'flex h-10 w-full items-center justify-center border-3 text-xs font-bold tracking-tight',
    'transition-[transform,box-shadow,background-color,color] duration-100 motion-reduce:transition-none',
    brutalSelectionContrast,
], {
    variants: {
        selected: {
            true: 'border-brutal bg-brutal-primary text-brutal-primary-foreground shadow-brutal-sm font-black',
            false: 'border-brutal-fg/20',
        },
        disabled: {
            true: 'cursor-not-allowed opacity-40',
            false: [
                'cursor-pointer hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-black hover:shadow-brutal-sm hover:border-brutal',
                brutalSurfacePress,
            ],
        },
        month: { true: 'uppercase' },
    },
})
