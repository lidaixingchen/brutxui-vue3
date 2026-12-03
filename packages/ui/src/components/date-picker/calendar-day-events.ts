import { nextTick } from 'vue'

export type CalendarDayEvents = Record<string, (event: Event) => void>

export function useCalendarDayEvents() {
    let dayUpdates: Array<() => void> | undefined

    function dayListeners(listeners: CalendarDayEvents, completeDayEvent?: (event: Event) => void): CalendarDayEvents {
        return Object.fromEntries(Object.entries(listeners).map(([name, listener]) => [
            name,
            (event: Event) => {
                const previous = dayUpdates
                const updates: Array<() => void> = []
                dayUpdates = updates
                try {
                    listener(event)
                    if (!updates.length) completeDayEvent?.(event)
                } finally {
                    dayUpdates = previous
                }

                // 等待 v-calendar 重新监听 modelValue，再将用户操作交给上层。
                if (updates.length) void nextTick(() => updates.forEach(update => update()))
            },
        ]))
    }

    function fromDayEvent<T>(listener: (value: T) => void) {
        return (value: T) => {
            dayUpdates?.push(() => listener(value))
        }
    }

    return { dayListeners, fromDayEvent }
}
