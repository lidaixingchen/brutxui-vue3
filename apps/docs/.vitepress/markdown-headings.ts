import type { MarkdownRenderer } from 'vitepress'

const wordBoundary = /(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/u

export function markdownHeadings(md: MarkdownRenderer): void {
    md.core.ruler.push('brutx-heading-breaks', (state) => {
        for (const [index, token] of state.tokens.entries()) {
            if (token.type !== 'heading_open' || token.tag !== 'h1') continue
            const inline = state.tokens[index + 1]
            if (!inline?.children) continue
            inline.children = inline.children.flatMap(child => {
                if (child.type !== 'text' || !wordBoundary.test(child.content)) return [child]
                return child.content.split(wordBoundary).flatMap((word, position) => {
                    const text = new state.Token('text', '', 0)
                    text.content = word
                    if (position === 0) return [text]
                    const opportunity = new state.Token('html_inline', '', 0)
                    opportunity.content = '<wbr>'
                    return [opportunity, text]
                })
            })
        }
    })
}
