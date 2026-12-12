import type { InjectionKey } from 'vue'
import type { DatePickerShortcut, DatePickerRangeShortcut, DateRange } from './types'

export type TimePart = 'hour' | 'minute' | 'second'

export const timeOptionAvailabilityKey: InjectionKey<(candidate: Date, part: TimePart) => boolean> =
    Symbol('date-time-picker-option-availability')

export function resolveShortcutValue(shortcut: DatePickerShortcut): Date {
    const value = typeof shortcut.value === 'function' ? shortcut.value() : shortcut.value
    // 克隆：避免消费端（emit/比较）与快捷项定义共享同一实例，原地修改污染定义
    return new Date(value.getTime())
}

export function resolveRangeShortcutValue(shortcut: DatePickerRangeShortcut): DateRange {
    const value = typeof shortcut.value === 'function' ? shortcut.value() : shortcut.value
    // 克隆：避免消费端（emit/比较）与快捷项定义共享同一实例，原地修改污染定义
    const [start, end] = [new Date(value[0]), new Date(value[1])]
    return start <= end ? [start, end] : [end, start]
}

function localDayStart(date: Date): number {
    return new Date(date).setHours(0, 0, 0, 0)
}

export function isDateWithinBounds(value: Date, minDate?: Date, maxDate?: Date): boolean {
    const valueTime = localDayStart(value)
    const minTime = minDate ? localDayStart(minDate) : -Infinity
    const maxTime = maxDate ? localDayStart(maxDate) : Infinity
    return !(valueTime < minTime || valueTime > maxTime)
}

export function clampDateToBounds(value: Date, minDate?: Date, maxDate?: Date): Date {
    let date = value
    if (minDate && date < minDate) date = minDate
    if (maxDate && date > maxDate) date = maxDate
    return new Date(date)
}

const MILLISECONDS_PER_MINUTE = 60_000

export function withLocalTime(
    date: Date,
    hours: number,
    minutes = date.getMinutes(),
    seconds = date.getSeconds(),
    preferredOffset = date.getTimezoneOffset(),
): Date {
    const result = new Date(date)
    result.setHours(hours, minutes, seconds)
    const offsetDifference = preferredOffset - result.getTimezoneOffset()
    if (!offsetDifference) return result

    // 保留重叠时间段原有的 UTC 偏移，候选时刻必须对应同一个本地时间。
    const alternate = new Date(result.getTime() + offsetDifference * MILLISECONDS_PER_MINUTE)
    return alternate.getTimezoneOffset() === preferredOffset ? alternate : result
}

export function useDatePickerPanelEvents<T>(
    update: (value: T | null) => void,
    clear: () => void,
) {
    let awaitingClearUpdate = false

    function onPanelClear() {
        // 面板的 clear 后会紧接着补发空值，弹出式入口一次提交即可。
        awaitingClearUpdate = true
        queueMicrotask(() => {
            awaitingClearUpdate = false
        })
        clear()
    }

    function onPanelUpdate(value: T | null) {
        const clearUpdate = awaitingClearUpdate && value === null
        awaitingClearUpdate = false
        if (!clearUpdate) update(value)
    }

    return { onPanelClear, onPanelUpdate }
}
