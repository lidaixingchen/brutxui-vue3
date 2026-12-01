type ApiDescriptionPart =
    | { kind: 'text' | 'code'; text: string }
    | { kind: 'link'; text: string; href: string }

function resolveHref(value: string): string | undefined {
    const href = value.trim()
    if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) return href
    if (/^(#|\?)/.test(href)) return href
    if (/^\/(?!\/)|^\.\.?\//.test(href)) return href
    return undefined
}

export function parseApiDescription(text: string): ApiDescriptionPart[] {
    const parts: ApiDescriptionPart[] = []
    const token = /\[([^\]]+)\]\(([^\s)]+)\)|`([^`]+)`/g
    let cursor = 0

    for (const match of text.matchAll(token)) {
        const index = match.index
        if (index > cursor) parts.push({ kind: 'text', text: text.slice(cursor, index) })

        const [, label, href, code] = match
        const safeHref = href && resolveHref(href)
        if (safeHref) parts.push({ kind: 'link', text: label, href: safeHref })
        else if (code !== undefined) parts.push({ kind: 'code', text: code })
        else parts.push({ kind: 'text', text: match[0] })
        cursor = index + match[0].length
    }

    if (cursor < text.length) parts.push({ kind: 'text', text: text.slice(cursor) })
    return parts
}
