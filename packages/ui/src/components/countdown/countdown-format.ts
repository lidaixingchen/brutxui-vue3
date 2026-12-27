import type { CountdownValue } from './types'

export const DEFAULT_COUNTDOWN_FORMAT = 'HH:mm:ss'
export const MILLISECONDS_PER_SECOND = 1000
const MILLISECONDS_PER_MINUTE = 60 * MILLISECONDS_PER_SECOND
const MILLISECONDS_PER_HOUR = 60 * MILLISECONDS_PER_MINUTE
const MILLISECONDS_PER_DAY = 24 * MILLISECONDS_PER_HOUR
const MILLISECOND_DIGITS = 3
const FORMAT_TOKENS = /\[([^\]]*)\]|DD|D|HH|H|mm|m|ss|s|SSS|SS|S/g

type Unit = 'D' | 'H' | 'm' | 's' | 'S'
type Segment = string | { unit: Unit; width: number }

/** 格式只在变更时解析。分组边界留在完整时间单位之间，秒和小数部分共用一组。 */
export function createCountdownFormatter(format: string) {
    let group: Segment[] = []
    const groups = [group]
    const units = new Set<Unit>()
    let offset = 0
    for (const match of format.matchAll(FORMAT_TOKENS)) {
        const [token, literal] = match
        const text = format.slice(offset, match.index)
        offset = match.index + token.length
        if (text) group.push(text)
        if (literal !== undefined) {
            group.push(literal)
            continue
        }
        const unit = token[0] as Unit
        if (units.size && unit !== 'S') {
            group = []
            groups.push(group)
        }
        units.add(unit)
        group.push({ unit, width: token.length })
    }
    if (offset < format.length) group.push(format.slice(offset))

    const precision = units.has('S') ? 'millisecond' : units.has('s') ? 'second' : 'coarse'

    function parts(remainingMs: number): string[] {
        let remainder = Math.max(0, Math.floor(remainingMs))
        function take(unit: Unit, duration: number) {
            if (!units.has(unit)) return 0
            const value = Math.floor(remainder / duration)
            remainder %= duration
            return value
        }

        // 缺省的高位单位累计进下一个显示单位，例如 mm:ss 可显示超过一小时的分钟数。
        const values = {
            D: take('D', MILLISECONDS_PER_DAY),
            H: take('H', MILLISECONDS_PER_HOUR),
            m: take('m', MILLISECONDS_PER_MINUTE),
            s: take('s', MILLISECONDS_PER_SECOND),
            S: remainder,
        }
        return groups.map(segments => segments.map(segment => {
            if (typeof segment === 'string') return segment
            const { unit, width } = segment
            const value = unit === 'S'
                ? Math.floor(values.S / 10 ** (MILLISECOND_DIGITS - width))
                : values[unit]
            return String(value).padStart(width, '0')
        }).join(''))
    }
    return { precision, parts }
}

export function formatCountdown(remainingMs: number, format = DEFAULT_COUNTDOWN_FORMAT): string {
    return createCountdownFormatter(format).parts(remainingMs).join('')
}

export function parseCountdownTarget(val: CountdownValue): number | null {
    if (val === null || val === undefined || val === '') return null
    if (val instanceof Date) {
        const t = val.getTime()
        return Number.isFinite(t) ? t : null
    }
    if (typeof val === 'number') {
        return Number.isFinite(val) ? val : null
    }
    if (typeof val === 'string') {
        const trimmed = val.trim()
        if (!trimmed) return null
        if (/^\d+$/.test(trimmed)) {
            const num = Number(trimmed)
            return Number.isFinite(num) ? num : null
        }
        const parsed = Date.parse(trimmed)
        return Number.isFinite(parsed) ? parsed : null
    }
    return null
}
