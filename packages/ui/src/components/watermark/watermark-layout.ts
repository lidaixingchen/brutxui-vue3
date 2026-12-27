import { splitGraphemes } from '@/lib/graphemes'

type Size = readonly [number, number]
const HALF_TURN_DEGREES = 180
const QUARTER_TURN_DEGREES = HALF_TURN_DEGREES / 2

export function watermarkRadians(rotation: number): number {
    return rotation * Math.PI / HALF_TURN_DEGREES
}

/** 图案的旋转外接矩形以中心对齐，间距始终沿平铺坐标轴计算。 */
export function watermarkTileSize(
    [width, height]: Size,
    rotation: number,
    [gapX, gapY]: Size,
    [minWidth, minHeight]: Size = [0, 0],
): [number, number] {
    const angle = Math.abs(rotation % HALF_TURN_DEGREES)
    const radians = watermarkRadians(angle)
    const cos = angle === QUARTER_TURN_DEGREES ? 0 : Math.abs(Math.cos(radians))
    const sin = Math.sin(radians)
    return [
        Math.ceil(Math.max(minWidth, width * cos + height * sin) + gapX),
        Math.ceil(Math.max(minHeight, width * sin + height * cos) + gapY),
    ]
}

export function wrapWatermarkLine(text: string, width: number, measure: (value: string) => number): string[] {
    if (measure(text) <= width) return [text]

    const lines: string[] = []
    let line = ''
    for (const word of text.trim().split(/\s+/u)) {
        const joined = line ? `${line} ${word}` : word
        if (measure(joined) <= width) {
            line = joined
            continue
        }
        if (line) lines.push(line)
        if (measure(word) <= width) {
            line = word
            continue
        }
        line = ''
        for (const character of splitGraphemes(word)) {
            if (line && measure(line + character) > width) {
                lines.push(line)
                line = ''
            }
            line += character
        }
    }
    lines.push(line)
    return lines
}
