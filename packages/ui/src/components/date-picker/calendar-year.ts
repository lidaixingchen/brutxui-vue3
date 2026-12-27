import type { CalendarRange } from './calendar-range-preview'

// v-calendar 的年份构造会把 0–99 映射到 1900–1999。平移一个公历周期可保留月长、星期和日期顺序。
export const GREGORIAN_CYCLE_YEARS = 400

export function toCalendarYear(year: number): number {
    return year + GREGORIAN_CYCLE_YEARS
}

export function fromCalendarYear(year: number): number {
    return year - GREGORIAN_CYCLE_YEARS
}

function shiftYear(date: Date, shift: (year: number) => number): Date {
    const result = new Date(date)
    result.setFullYear(shift(date.getFullYear()))
    return result
}

export function toCalendarDate(date: Date): Date {
    return shiftYear(date, toCalendarYear)
}

export function fromCalendarDate(date: Date): Date {
    return shiftYear(date, fromCalendarYear)
}

export function mapCalendarValue(
    value: Date | CalendarRange | null,
    mapDate: (date: Date) => Date,
): Date | CalendarRange | null {
    if (value === null) return null
    if (value instanceof Date) return mapDate(value)
    return { start: mapDate(value.start), end: mapDate(value.end) }
}
