import { cva } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { brutalSurfacePress } from './brutal-interaction-variants'
import { cn } from './utils'
import './calendar-grid.css'

const calendarDayVariants = cva([
    'relative flex cursor-pointer border-3 font-semibold',
    'transition-[transform,box-shadow,background-color,color] duration-100 motion-reduce:transition-none',
    'hover:border-brutal hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-bold hover:shadow-brutal-sm',
    brutalSurfacePress,
], {
    variants: {
        mode: {
            default: 'h-6 w-6 sm:h-8 sm:w-8 items-center justify-center border-transparent text-[10px] sm:text-xs',
            card: 'h-auto min-h-16 flex-col items-stretch justify-start border-brutal p-1 text-[10px] sm:text-xs',
        },
        today: { true: 'bg-brutal-secondary text-brutal-secondary-foreground font-black border-brutal' },
        outside: { true: 'text-brutal-muted-foreground opacity-40' },
        disabled: { true: 'opacity-40 cursor-not-allowed pointer-events-none' },
    },
})

interface CalendarDay {
    isToday?: boolean
    inMonth?: boolean
    isDisabled?: boolean
}

export function calendarDayProps(
    day: CalendarDay,
    attrs: { class?: ClassValue },
    mode: 'default' | 'card' = 'default',
    disabled = false,
) {
    // v-calendar 会根据选区填充 contentClass，拖动预览使用独立标记。
    const content = clsx(attrs.class)
    const classes = content.split(' ')
    const selected = classes.includes('brutal-selected-content') || classes.includes('brutal-week-range-content')
    return {
        ...attrs,
        class: cn(calendarDayVariants({
            mode,
            today: day.isToday && !selected,
            outside: !day.inMonth,
            disabled: day.isDisabled,
        }), content),
        'aria-current': day.isToday ? 'date' as const : undefined,
        'aria-pressed': disabled ? undefined : selected,
        ...(disabled && { role: 'group', tabindex: undefined, 'aria-disabled': undefined }),
    }
}
