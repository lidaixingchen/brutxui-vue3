const ALLOWED_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])
const RELATIVE_LINK_BASE = 'https://example.invalid'

export function isSafeNavigationHref(href: unknown): href is string {
    if (typeof href !== 'string' || !href.trim()) return false
    try {
        return ALLOWED_LINK_PROTOCOLS.has(new URL(href, RELATIVE_LINK_BASE).protocol)
    } catch {
        return false
    }
}
