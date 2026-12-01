import type { ApiLocale } from './api-types'

const SECTION_HEADING = /<h(\d*).*?>(.*?<a.*? href="#.*?".*?>.*?<\/a>)<\/h\1>/gi
const HEADING_ANCHOR = /(.*?)<a.*? href="#(.*?)".*?>.*?<\/a>/i
const API_MEMBER_TEXT = /^<p data-api-search="(zh-CN|en)">([\s\S]*?)<\/p>/u
const SEARCH_PHRASE_LIMIT = 12
const chineseWords = new Intl.Segmenter('zh-CN', { granularity: 'word' })
const htmlEntityText: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }

export function renderApiSearchText(escapedText: string, locale: ApiLocale): string {
    return `<p data-api-search="${locale}">${escapedText}</p>`
}

function stripTags(html: string): string {
    return html.replace(/<[^>]*>/gu, '')
}

function chinesePhrases(text: string): string[] {
    const phrases = new Set<string>()
    for (const [han] of text.matchAll(/\p{Script=Han}+/gu)) {
        const characters = Array.from(han)
        let offset = 0
        for (const { segment } of chineseWords.segment(han)) {
            // MiniSearch 已支持词首匹配，从每个词起点索引一个定长片段即可。
            if (offset > 0 && offset < characters.length - 1) {
                phrases.add(characters.slice(offset, offset + SEARCH_PHRASE_LIMIT).join(''))
            }
            offset += Array.from(segment).length
        }
    }
    return [...phrases]
}

function searchableText(html: string): string {
    const apiMember = API_MEMBER_TEXT.exec(html)
    if (!apiMember) return stripTags(html)

    const [, locale, escapedText] = apiMember
    const text = escapedText.replace(/&(amp|lt|gt|quot|#39);/gu, (_, entity: string) => htmlEntityText[entity])
    const rest = stripTags(html.slice(apiMember[0].length))
    const phrases = locale === 'zh-CN' ? chinesePhrases(text) : []
    return [text, ...phrases, rest].join(' ')
}

export function* splitApiSearchSections(_file: string, html: string) {
    const parts = html.split(SECTION_HEADING)
    const parentTitles: string[] = []
    for (let index = 1; index < parts.length; index += 3) {
        const [level, heading, content] = parts.slice(index, index + 3)
        const match = HEADING_ANCHOR.exec(heading)
        if (!match || !content) continue

        const title = stripTags(match[1]).trim()
        if (!title) continue
        const depth = Number(level) - 1
        const titles = [...parentTitles.slice(0, depth).filter(Boolean), title]
        yield { anchor: match[2], titles, text: searchableText(content) }
        if (depth === 0) parentTitles.length = 0
        parentTitles[depth] = title
    }
}
