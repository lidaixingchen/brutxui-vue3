import type { ApiLocale } from './api-types'

const SECTION_HEADING = /<!--[\s\S]*?-->|<h([1-6])\b[^>]*>(.*?<a.*? href="#.*?".*?>.*?<\/a>)<\/h\1>/giu
const HEADING_ANCHOR = /(.*?)<a.*? href="#(.*?)".*?>.*?<\/a>/i
const SEARCH_PHRASE_LIMIT = 12
const chineseWords = new Intl.Segmenter('zh-CN', { granularity: 'word' })

export interface ApiSearchPanel {
    offset: number
    locale: ApiLocale
    members: { anchor: string; title: string; text: string }[]
}

export interface ApiSearchPage {
    html: string
    panels: ApiSearchPanel[]
}

function stripTags(html: string): string {
    return html.replace(/<!--[\s\S]*?-->|<[^>]*>/gu, '')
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

function headingDetails(heading: string) {
    const anchor = HEADING_ANCHOR.exec(heading)
    if (!anchor) return
    const title = stripTags(anchor[1]).trim()
    if (title) return { anchor: anchor[2], title }
}

function* memberSections(panel: ApiSearchPanel, parents: string[]) {
    for (const member of panel.members) {
        const phrases = panel.locale === 'zh-CN' ? chinesePhrases(member.text) : []
        yield { anchor: member.anchor, titles: [...parents, member.title], text: [member.text, ...phrases].join(' ') }
    }
}

export function* splitApiSearchSections(_file: string, input: string) {
    if (!input) return
    const { html, panels }: ApiSearchPage = JSON.parse(input)
    const parentTitles: string[] = []
    let anchor = ''
    let contentStart = 0
    let panelIndex = 0

    function* section(end: number) {
        const content = html.slice(contentStart, end)
        const titles = parentTitles.filter(Boolean)
        if (anchor && (content || panels[panelIndex]?.offset <= end)) {
            yield { anchor, titles, text: stripTags(content) }
        }
        while (panels[panelIndex]?.offset <= end) {
            yield* memberSections(panels[panelIndex], titles)
            panelIndex += 1
        }
    }

    for (const match of html.matchAll(SECTION_HEADING)) {
        const [, level, heading] = match
        if (!heading) continue
        const details = headingDetails(heading)
        if (!details) continue
        yield* section(match.index)

        const depth = Number(level) - 1
        parentTitles.length = depth + 1
        parentTitles[depth] = details.title
        anchor = details.anchor
        contentStart = match.index + match[0].length
    }
    yield* section(html.length)
}
