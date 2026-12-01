import type { Router } from 'vitepress'

export const API_ANCHOR_NAVIGATION_EVENT = 'brutx:api-anchor-navigation'

export function installApiAnchorNavigation(router: Router): void {
    if (typeof window === 'undefined') return

    const notify = () => {
        if (window.location.hash) window.dispatchEvent(new Event(API_ANCHOR_NAVIGATION_EVENT))
    }
    const afterRouteChange = router.onAfterRouteChange ?? router.onAfterRouteChanged
    router.onAfterRouteChange = async (target) => {
        await afterRouteChange?.(target)
        notify()
    }

    // VitePress 拦截同页链接，只有散列值变化时才会发出 hashchange。
    window.addEventListener('click', (event) => {
        if (!event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || !(event.target instanceof Element)) return
        const link = event.target.closest<HTMLAnchorElement>('a[href]')
        if (link?.href === window.location.href) notify()
    }, { capture: true })
}
