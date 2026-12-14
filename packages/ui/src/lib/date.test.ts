import { execFileSync } from 'node:child_process'
import {
    formatDate,
    parseFormattedDate,
    getISOWeekNumber,
    getISOWeekYear,
    getWeekStartDate,
} from './date'

describe('getWeekStartDate', () => {
    it('returns Monday for a weekday date with weekStartsOn=1', () => {
        // 2026-06-26 是周五，周一起始的周应为 2026-06-22
        const start = getWeekStartDate(new Date(2026, 5, 26), 1)
        expect(start.getFullYear()).toBe(2026)
        expect(start.getMonth()).toBe(5)
        expect(start.getDate()).toBe(22)
    })

    it('handles cross-month boundary (week ending in next month)', () => {
        // 2026-08-31 是周一，周起始即当天；周结束于 9 月
        const start = getWeekStartDate(new Date(2026, 7, 31), 1)
        expect(start.getDate()).toBe(31)
        const end = new Date(start)
        end.setDate(end.getDate() + 6)
        expect(end.getMonth()).toBe(8)
        expect(end.getDate()).toBe(6)
    })

    it('handles cross-year boundary (week starting in previous year)', () => {
        // 2026-01-03 是周六，周一起始的周起始于 2025-12-29
        const start = getWeekStartDate(new Date(2026, 0, 3), 1)
        expect(start.getFullYear()).toBe(2025)
        expect(start.getMonth()).toBe(11)
        expect(start.getDate()).toBe(29)
    })

    it('supports weekStartsOn=0 (Sunday)', () => {
        // 2026-01-03（周六）周日起始的周起始于 2025-12-28
        const start = getWeekStartDate(new Date(2026, 0, 3), 0)
        expect(start.getFullYear()).toBe(2025)
        expect(start.getMonth()).toBe(11)
        expect(start.getDate()).toBe(28)
    })

    it('defaults to Monday when weekStartsOn omitted', () => {
        const start = getWeekStartDate(new Date(2026, 5, 26))
        expect(start.getDate()).toBe(22)
    })
})

describe('formatDate', () => {
    it('returns empty string for null', () => {
        expect(formatDate(null, 'YYYY-MM-DD')).toBe('')
    })

    it('returns empty string for undefined', () => {
        expect(formatDate(undefined, 'YYYY-MM-DD')).toBe('')
    })

    it('formats YYYY-MM-DD correctly', () => {
        const date = new Date(2026, 0, 5)
        expect(formatDate(date, 'YYYY-MM-DD')).toBe('2026-01-05')
    })

    it('formats YYYY/MM/DD correctly', () => {
        const date = new Date(2026, 11, 25)
        expect(formatDate(date, 'YYYY/MM/DD')).toBe('2026/12/25')
    })

    it('formats YYYY-MM-DD HH:mm:ss correctly', () => {
        const date = new Date(2026, 0, 5, 14, 30, 45)
        expect(formatDate(date, 'YYYY-MM-DD HH:mm:ss')).toBe('2026-01-05 14:30:45')
    })

    it('pads single digit month and day', () => {
        const date = new Date(2026, 0, 1)
        expect(formatDate(date, 'YYYY-MM-DD')).toBe('2026-01-01')
    })

    it('handles time-only format', () => {
        const date = new Date(2026, 0, 1, 9, 5, 3)
        expect(formatDate(date, 'HH:mm:ss')).toBe('09:05:03')
    })

    it('handles custom separator', () => {
        const date = new Date(2026, 5, 26)
        expect(formatDate(date, 'YYYY.MM.DD')).toBe('2026.06.26')
    })

    it('formats YY as two-digit year', () => {
        const date = new Date(2026, 0, 5)
        expect(formatDate(date, 'YY-MM-DD')).toBe('26-01-05')
    })

    it('formats YY for years in 1900s', () => {
        const date = new Date(1998, 5, 26)
        expect(formatDate(date, 'YY')).toBe('98')
    })

    it('does not conflict YY with YYYY', () => {
        const date = new Date(2026, 0, 5)
        expect(formatDate(date, 'YYYY YY')).toBe('2026 26')
    })

    it('formats WW as ISO week number with zero padding', () => {
        // 2026-01-01 是周四，所以 ISO week 1 的周一是 2025-12-29，2026-01-05 是 week 2 的周一
        const date = new Date(2026, 0, 5)
        expect(formatDate(date, 'YYYY-WW')).toBe('2026-02')
    })

    it('formats WW with two-digit padding for week 10+', () => {
        // 2026-03-09 大约是第 11 周
        const date = new Date(2026, 2, 9)
        const weekNum = getISOWeekNumber(date)
        expect(formatDate(date, 'YYYY-WW')).toBe(`2026-${pad2(weekNum)}`)
    })
})

function pad2(value: number): string {
    return value.toString().padStart(2, '0')
}

describe('parseFormattedDate', () => {
    it.each([
        {
            timeZone: 'America/Los_Angeles',
            format: 'YYYY-MM-DD HH:mm:ss',
            cases: [
                ['2026-3-8 1:2:3', '2026-03-08 01:02:03'],
                ['2026-03-08 01:30:15', '2026-03-08 01:30:15'],
                ['2026-03-08 02:30:15', null],
                ['2026-03-08 03:30:15', '2026-03-08 03:30:15'],
                ['2026-11-01 01:30:15', '2026-11-01 01:30:15'],
            ],
        },
        {
            timeZone: 'UTC',
            format: 'YYYY-MM-DD HH:mm:ss',
            cases: [['2026-03-08 02:30:15', '2026-03-08 02:30:15']],
        },
        {
            timeZone: 'America/Sao_Paulo',
            format: 'YYYY-WW HH:mm',
            cases: [['1997-41 00:10', null], ['1997-41 01:10', '1997-41 01:10']],
        },
        {
            timeZone: 'America/Sao_Paulo',
            format: 'YYYY-WW mm:ss',
            cases: [['1997-41 10:20', '1997-41 10:20']],
        },
        {
            timeZone: 'America/Sao_Paulo',
            format: 'YYYY-MM-DD',
            cases: [['1997-10-06', '1997-10-06']],
        },
        {
            timeZone: 'Australia/Lord_Howe',
            format: 'YYYY-MM-DD HH:mm',
            cases: [['2026-10-04 02:15', null], ['2026-10-04 02:45', '2026-10-04 02:45']],
        },
        {
            timeZone: 'Africa/Monrovia',
            format: 'YYYY-MM-DD ss',
            cases: [['1972-01-07 01', null]],
        },
    ])('checks explicit local time fields in $timeZone for $format', ({ timeZone, format, cases }) => {
        const result = execFileSync(process.execPath, [
            '--import', 'tsx', '--input-type=module', '-e',
            `import { formatDate, parseFormattedDate } from './src/lib/date.ts';
             const { format, input } = JSON.parse(process.argv[1]);
             const output = input.map((value) => {
                 const parsed = parseFormattedDate(value, format);
                 return parsed === null ? null : formatDate(parsed, format);
             });
             console.log(JSON.stringify(output));`,
            JSON.stringify({ format, input: cases.map(([input]) => input) }),
        ], {
            env: { ...process.env, TZ: timeZone },
            encoding: 'utf8',
        })
        expect(JSON.parse(result)).toEqual(cases.map(([, expected]) => expected))
    })

    it.each([['0099', 99], ['0999', 999], ['2026', 2026]])('roundtrips calendar year %s', (textYear, year) => {
        const date = new Date(2026, 0, 5)
        date.setFullYear(year)
        const format = 'YYYY-MM-DD'
        const text = `${textYear}-01-05`
        expect(formatDate(date, format)).toBe(text)
        expect(parseFormattedDate(text, format)).toEqual(date)

        date.setHours(14, 30, 45)
        expect(formatDate(date, `${format} HH:mm:ss`)).toBe(`${text} 14:30:45`)
        expect(parseFormattedDate(`${text} 14:30:45`, `${format} HH:mm:ss`)).toEqual(date)
    })

    it.each([
        [99, 0, 1, '0099-01', '0098-12-29'],
        [99, 11, 31, '0099-53', '0099-12-28'],
        [999, 0, 1, '0999-01', '0998-12-31'],
        [999, 11, 31, '1000-01', '0999-12-30'],
        [2026, 0, 1, '2026-01', '2025-12-29'],
    ])('roundtrips the ISO week of %i-%i-%i', (year, month, day, week, monday) => {
        const date = new Date(2026, 0, 1)
        date.setFullYear(year, month, day)
        const [isoYear, isoWeek] = week.split('-').map(Number)
        expect(getISOWeekYear(date)).toBe(isoYear)
        expect(getISOWeekNumber(date)).toBe(isoWeek)
        expect(formatDate(date, 'YYYY-WW')).toBe(week)
        expect(formatDate(parseFormattedDate(week, 'YYYY-WW'), 'YYYY-MM-DD')).toBe(monday)
        expect(formatDate(parseFormattedDate(`${week} 14:30:45`, 'YYYY-WW HH:mm:ss'), 'YYYY-MM-DD HH:mm:ss'))
            .toBe(`${monday} 14:30:45`)
        expect(parseFormattedDate(formatDate(date, 'YYYY-MM-DD-WW'), 'YYYY-MM-DD-WW')).toEqual(date)
    })

    it('parses YYYY-MM-DD correctly', () => {
        const result = parseFormattedDate('2026-01-05', 'YYYY-MM-DD')
        expect(result).not.toBeNull()
        expect(result!.getFullYear()).toBe(2026)
        expect(result!.getMonth()).toBe(0)
        expect(result!.getDate()).toBe(5)
    })

    it('parses date-only strings as local midnight', () => {
        const result = parseFormattedDate('2026-01-05', 'YYYY-MM-DD')
        expect(result).not.toBeNull()
        expect(result!.getTime()).toBe(new Date(2026, 0, 5).getTime())
        expect(result!.getHours()).toBe(0)
        expect(result!.getMinutes()).toBe(0)
        expect(result!.getSeconds()).toBe(0)
    })

    it('parses YYYY/MM/DD correctly', () => {
        const result = parseFormattedDate('2026/12/25', 'YYYY/MM/DD')
        expect(result).not.toBeNull()
        expect(result!.getMonth()).toBe(11)
        expect(result!.getDate()).toBe(25)
    })

    it('parses YYYY-MM-DD HH:mm:ss correctly', () => {
        const result = parseFormattedDate('2026-01-05 14:30:45', 'YYYY-MM-DD HH:mm:ss')
        expect(result).not.toBeNull()
        expect(result!.getHours()).toBe(14)
        expect(result!.getMinutes()).toBe(30)
        expect(result!.getSeconds()).toBe(45)
    })

    it('parses single digit month and day', () => {
        const result = parseFormattedDate('2026-1-5', 'YYYY-MM-DD')
        expect(result).not.toBeNull()
        expect(result!.getMonth()).toBe(0)
        expect(result!.getDate()).toBe(5)
    })

    it('returns null for empty string', () => {
        expect(parseFormattedDate('', 'YYYY-MM-DD')).toBeNull()
    })

    it('returns null for non-matching format', () => {
        expect(parseFormattedDate('not-a-date', 'YYYY-MM-DD')).toBeNull()
    })

    it('returns null for partial match', () => {
        expect(parseFormattedDate('2026-01', 'YYYY-MM-DD')).toBeNull()
    })

    it('returns null for overflow dates', () => {
        expect(parseFormattedDate('2026-02-31', 'YYYY-MM-DD')).toBeNull()
        expect(parseFormattedDate('2026-13-01', 'YYYY-MM-DD')).toBeNull()
        expect(parseFormattedDate('2026-01-01 25:00:00', 'YYYY-MM-DD HH:mm:ss')).toBeNull()
    })

    it('handles time-only format', () => {
        const result = parseFormattedDate('09:05:03', 'HH:mm:ss')
        expect(result).not.toBeNull()
        expect(result!.getHours()).toBe(9)
        expect(result!.getMinutes()).toBe(5)
        expect(result!.getSeconds()).toBe(3)
    })

    it('handles custom separator', () => {
        const result = parseFormattedDate('2026.06.26', 'YYYY.MM.DD')
        expect(result).not.toBeNull()
        expect(result!.getMonth()).toBe(5)
        expect(result!.getDate()).toBe(26)
    })

    it('parses YY as 2000s when below pivot', () => {
        const result = parseFormattedDate('26-01-05', 'YY-MM-DD')
        expect(result).not.toBeNull()
        expect(result!.getFullYear()).toBe(2026)
    })

    it('parses YY as 1900s when at or above pivot', () => {
        const result = parseFormattedDate('98-06-26', 'YY-MM-DD')
        expect(result).not.toBeNull()
        expect(result!.getFullYear()).toBe(1998)
    })

    it('parses YYYY-WW as the Monday of that ISO week', () => {
        // 2026-W01 的周一是 2025-12-29（2026-01-01 是周四，故 week 1 的周一在前一年 12 月）
        const result = parseFormattedDate('2026-01', 'YYYY-WW')
        expect(result).not.toBeNull()
        expect(result!.getDay()).toBe(1) // 周一
        expect(getISOWeekNumber(result!)).toBe(1)
        // 该日期在 ISO 周历中属于 2026 年第 1 周，但日历上属于 2025-12-29
        expect(result!.getFullYear()).toBe(2025)
        expect(result!.getMonth()).toBe(11)
        expect(result!.getDate()).toBe(29)
    })

    it('parses YYYY-WW for week 2 correctly (Monday in same year)', () => {
        // 2026-W02 的周一是 2026-01-05
        const result = parseFormattedDate('2026-02', 'YYYY-WW')
        expect(result).not.toBeNull()
        expect(result!.getFullYear()).toBe(2026)
        expect(result!.getMonth()).toBe(0)
        expect(result!.getDate()).toBe(5)
        expect(result!.getDay()).toBe(1) // 周一
    })

    it('roundtrips YYYY-WW format', () => {
        // 取一个日期，格式化为 YYYY-WW，再解析回来，应得到同一周周一
        const original = new Date(2026, 2, 11) // 某个周三
        const formatted = formatDate(original, 'YYYY-WW')
        const parsed = parseFormattedDate(formatted, 'YYYY-WW')
        expect(parsed).not.toBeNull()
        // 解析结果应为 original 所在周的周一
        expect(getISOWeekNumber(parsed!)).toBe(getISOWeekNumber(original))
        expect(parsed!.getDay()).toBe(1) // 周一
    })

    it('returns null for invalid WW week number', () => {
        expect(parseFormattedDate('2026-00', 'YYYY-WW')).toBeNull()
        expect(parseFormattedDate('2026-54', 'YYYY-WW')).toBeNull()
    })

    it('WW is ignored when MM/DD is also provided', () => {
        // MM/DD 与 WW 共存时优先使用 MM/DD，避免语义冲突
        const result = parseFormattedDate('2026-03-09-11', 'YYYY-MM-DD-WW')
        expect(result).not.toBeNull()
        expect(result!.getMonth()).toBe(2) // 3月
        expect(result!.getDate()).toBe(9)
    })
})
