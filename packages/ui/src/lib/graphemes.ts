let segmenter: Intl.Segmenter | undefined

/** 按用户看到的完整字符切分，保留重音、旗帜和组合表情。 */
export function splitGraphemes(text: string): string[] {
    if (typeof Intl.Segmenter !== 'function') return Array.from(text)
    segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    return Array.from(segmenter.segment(text), part => part.segment)
}
