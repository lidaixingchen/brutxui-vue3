import type { FormatNumberOptions, StatisticValue } from './types'

export interface ParseResult {
    isNegative: boolean
    intPart: string
    fracPart: string
}

const NUMERIC_REGEX = /^[+-]?(?:(?:\d+(?:\.\d*)?)|\.\d+)(?:[eE][+-]?\d+)?$/
const MAX_SUPPORTED_PRECISION = 20

export function parseNumericString(raw: string): ParseResult | null {
    const trimmed = raw.trim()
    if (!trimmed || !NUMERIC_REGEX.test(trimmed)) {
        return null
    }

    const match = trimmed.match(/^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/)
    if (!match) return null

    const sign = match[1] === '-'
    let intPart = match[2] || (match[4] ? '0' : '')
    let fracPart = match[3] || match[4] || ''
    const exp = match[5] ? parseInt(match[5], 10) : 0

    if (exp !== 0) {
        if (exp > 0) {
            if (fracPart.length <= exp) {
                intPart = intPart + fracPart.padEnd(exp, '0')
                fracPart = ''
            } else {
                intPart = intPart + fracPart.slice(0, exp)
                fracPart = fracPart.slice(exp)
            }
        } else {
            const shift = -exp
            if (intPart.length <= shift) {
                fracPart = intPart.padStart(shift, '0') + fracPart
                intPart = '0'
            } else {
                fracPart = intPart.slice(intPart.length - shift) + fracPart
                intPart = intPart.slice(0, intPart.length - shift)
            }
        }
    }

    intPart = intPart.replace(/^0+(?=\d)/, '') || '0'

    return { isNegative: sign, intPart, fracPart }
}

export function parseNumeric(value: StatisticValue): ParseResult | null {
    if (value === null || value === undefined || value === '') return null
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) return null
        return parseNumericString(value.toString())
    }
    if (typeof value === 'bigint') {
        const isNegative = value < 0n
        const absVal = isNegative ? -value : value
        return { isNegative, intPart: absVal.toString(), fracPart: '' }
    }
    if (typeof value === 'string') {
        return parseNumericString(value)
    }
    return null
}

export function roundFraction(
    fractionStr: string,
    precision: number,
): { carry: bigint; fraction: string } {
    if (precision <= 0) {
        if (!fractionStr) return { carry: 0n, fraction: '' }
        const firstDigit = Number(fractionStr[0] ?? '0')
        return { carry: firstDigit >= 5 ? 1n : 0n, fraction: '' }
    }

    if (fractionStr.length <= precision) {
        return { carry: 0n, fraction: fractionStr.padEnd(precision, '0') }
    }

    const keepPart = fractionStr.slice(0, precision)
    const nextDigit = Number(fractionStr[precision] ?? '0')

    if (nextDigit < 5) {
        return { carry: 0n, fraction: keepPart }
    }

    const rounded = BigInt(keepPart) + 1n
    const roundedStr = rounded.toString().padStart(precision, '0')
    if (roundedStr.length > precision) {
        return { carry: 1n, fraction: '0'.repeat(precision) }
    }
    return { carry: 0n, fraction: roundedStr }
}

export function formatStatisticValue(value: StatisticValue, options: FormatNumberOptions = {}): string {
    return formatStatisticGroups(value, options).join('')
}

export function formatStatisticGroups(
    value: StatisticValue,
    options: FormatNumberOptions = {},
): string[] {
    const {
        locale = 'zh-CN',
        precision,
        decimalSeparator,
        groupSeparator,
        placeholder = '-',
    } = options

    const parsed = parseNumeric(value)
    if (!parsed) {
        return [placeholder]
    }

    const { fracPart } = parsed
    let { isNegative, intPart } = parsed

    let fractionResult: string
    if (precision !== undefined) {
        const safePrecision = Math.min(MAX_SUPPORTED_PRECISION, Math.max(0, Math.floor(precision)))
        const { carry, fraction } = roundFraction(fracPart, safePrecision)
        if (carry > 0n) {
            const newInt = BigInt(intPart) + carry
            intPart = newInt.toString()
        }
        fractionResult = fraction
    } else {
        fractionResult = fracPart
    }

    if (intPart === '0' && (!fractionResult || /^0+$/.test(fractionResult))) {
        isNegative = false
    }

    // 让 Intl 决定符号、方向和小数点的位置，实际小数沿用精确舍入后的字符串。
    const numberOptions: Intl.NumberFormatOptions = {
        useGrouping: true,
        minimumFractionDigits: fractionResult ? 1 : 0,
    }
    let nf: Intl.NumberFormat
    try {
        nf = new Intl.NumberFormat(locale, numberOptions)
    } catch {
        nf = new Intl.NumberFormat('zh-CN', numberOptions)
    }

    const magnitude = BigInt(intPart)
    const integer = isNegative ? (magnitude === 0n ? -0 : -magnitude) : magnitude
    const groups: string[] = []
    let current = ''
    for (const part of nf.formatToParts(integer)) {
        if (part.type === 'group') {
            groups.push(current + (groupSeparator ?? part.value))
            current = ''
        } else if (part.type === 'decimal') {
            current += decimalSeparator ?? part.value
        } else if (part.type === 'fraction') {
            current += localizeFraction(fractionResult, nf)
        } else {
            current += part.value
        }
    }
    groups.push(current)
    return groups
}

function localizeFraction(fraction: string, formatter: Intl.NumberFormat) {
    const { locale, numberingSystem } = formatter.resolvedOptions()
    if (numberingSystem === 'latn') return fraction

    const digits = new Intl.NumberFormat(locale, { numberingSystem, useGrouping: false })
    return fraction.replace(/\d/g, digit => digits.format(Number(digit)))
}
