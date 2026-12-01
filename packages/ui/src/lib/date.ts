import { TWO_DIGIT_YEAR_PIVOT } from './defaults'

const YEAR_TOKEN_WIDTH = 'YYYY'.length

function pad2(value: number): string {
    return value.toString().padStart(2, '0')
}

export function formatYear(year: number): string {
    const value = String(year)
    return year < 0 ? value : value.padStart(YEAR_TOKEN_WIDTH, '0')
}

function createLocalDate(year: number, month: number, day: number, hours = 0, minutes = 0, seconds = 0): Date {
    // setFullYear 按原值设置 0–99 年。
    const date = new Date(0)
    date.setHours(hours, minutes, seconds, 0)
    date.setFullYear(year, month, day)
    return date
}

/** 校验时分秒是否在合法范围内，避免 Date 构造函数对越界值自动进位（如 00:60 → 01:00） */
function isValidTime(hours: number, minutes: number, seconds: number): boolean {
    return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 && seconds >= 0 && seconds <= 59
}

function pivotTwoDigitYear(twoDigitYear: number): number {
    return twoDigitYear >= TWO_DIGIT_YEAR_PIVOT ? 1900 + twoDigitYear : 2000 + twoDigitYear
}

function getISOWeekThursday(date: Date): Date {
    const d = new Date(0)
    d.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate())
    const dayNum = d.getUTCDay() || 7
    d.setUTCDate(d.getUTCDate() + 4 - dayNum)
    return d
}

export function getISOWeekNumber(date: Date): number {
    const d = getISOWeekThursday(date)
    const yearStart = new Date(0)
    yearStart.setUTCFullYear(d.getUTCFullYear())
    return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
}

/** ISO 8601 周年份：跨年时与自然年可能不同（如 2024-12-31 属于 2025-W01） */
export function getISOWeekYear(date: Date): number {
    return getISOWeekThursday(date).getUTCFullYear()
}

export function getWeekStartDate(date: Date, weekStartsOn: 0 | 1 = 1): Date {
    const result = new Date(date)
    const day = result.getDay()
    const diff = weekStartsOn === 1
        ? (day === 0 ? -6 : 1 - day)
        : -day
    result.setDate(result.getDate() + diff)
    result.setHours(0, 0, 0, 0)
    return result
}

export function formatDate(date: Date | null | undefined, format: string): string {
    if (!date || Number.isNaN(date.getTime())) return ''
    // 仅周格式采用 ISO 周年份，含 MM/DD 时保留公历年。
    const year = format.includes('WW') && !format.includes('MM') && !format.includes('DD')
        ? getISOWeekYear(date)
        : date.getFullYear()
    const yearText = formatYear(year)
    const tokens: Record<string, string> = {
        YYYY: yearText,
        YY: yearText.slice(-2),
        MM: pad2(date.getMonth() + 1),
        DD: pad2(date.getDate()),
        HH: pad2(date.getHours()),
        mm: pad2(date.getMinutes()),
        ss: pad2(date.getSeconds()),
        WW: pad2(getISOWeekNumber(date)),
    }
    let result = format
    for (const [token, value] of Object.entries(tokens)) {
        result = result.replace(new RegExp(token, 'g'), value)
    }
    return result
}

export function parseFormattedDate(text: string, format: string): Date | null {
    if (!text) return null
    const trimmed = text.trim()
    const escaped = format.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const tokenRegex = escaped
        .replace(/YYYY/g, `(\\d{${YEAR_TOKEN_WIDTH}})`)
        .replace(/YY/g, '(\\d{2})')
        .replace(/MM/g, '(\\d{1,2})')
        .replace(/DD/g, '(\\d{1,2})')
        .replace(/HH/g, '(\\d{1,2})')
        .replace(/WW/g, '(\\d{1,2})')
        .replace(/mm/g, '(\\d{1,2})')
        .replace(/ss/g, '(\\d{1,2})')
    const match = trimmed.match(new RegExp(`^${tokenRegex}$`))
    if (!match) return null
    const formatTokens: string[] = []
    let i = 0
    while (i < format.length) {
        let matched = false
        for (const token of ['YYYY', 'YY', 'MM', 'DD', 'HH', 'WW', 'mm', 'ss']) {
            if (format.startsWith(token, i)) {
                formatTokens.push(token)
                i += token.length
                matched = true
                break
            }
        }
        if (!matched) i += 1
    }
    const parts: Record<string, number> = {}
    formatTokens.forEach((token, index) => {
        const value = parseInt(match[index + 1], 10)
        if (!Number.isNaN(value)) parts[token] = value
    })
    const year = parts.YYYY ?? (parts.YY !== undefined ? pivotTwoDigitYear(parts.YY) : new Date().getFullYear())

    // 若提供 WW（ISO 周数）而未提供 MM/DD，按 ISO 8601 反推该周周一的日期；
    // 否则 WW 与 MM/DD 共存时优先使用 MM/DD（避免语义冲突）
    if (parts.WW !== undefined && parts.MM === undefined && parts.DD === undefined) {
        const isoDate = dateFromISOWeek(year, parts.WW)
        if (!isoDate) return null
        const hours = parts.HH ?? 0
        const minutes = parts.mm ?? 0
        const seconds = parts.ss ?? 0
        if (!isValidTime(hours, minutes, seconds)) return null
        const date = createLocalDate(isoDate.getFullYear(), isoDate.getMonth(), isoDate.getDate(), hours, minutes, seconds)
        if (Number.isNaN(date.getTime())) return null
        return date
    }
    const month = (parts.MM ?? 1) - 1
    const day = parts.DD ?? 1
    const hours = parts.HH ?? 0
    const minutes = parts.mm ?? 0
    const seconds = parts.ss ?? 0
    if (!isValidTime(hours, minutes, seconds)) return null
    const date = createLocalDate(year, month, day, hours, minutes, seconds)
    if (Number.isNaN(date.getTime())) return null
    if (date.getFullYear() !== year) return null
    if (date.getMonth() !== month) return null
    if (date.getDate() !== day) return null
    return date
}

// 按 ISO 8601 周数反推该周周一的日期：week 1 是包含当年第一个周四的周
function dateFromISOWeek(year: number, week: number): Date | null {
    if (week < 1 || week > 53) return null
    // Jan 4 始终在第 1 周
    const result = getWeekStartDate(createLocalDate(year, 0, 4))
    result.setDate(result.getDate() + (week - 1) * 7)
    // 仅部分年份存在第 53 周，回验避免静默返回下一年的第 1 周日期
    if (getISOWeekNumber(result) !== week) return null
    return result
}
