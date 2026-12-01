import { computed, onMounted, ref } from 'vue'
import { useData, type Router } from 'vitepress'
import { languageMenuHref, type LanguageMenuTarget } from '../../site-translations'

const query = ref('')

export function installLanguageMenuNavigation(router: Router): void {
    if (typeof window === 'undefined') return

    query.value = window.location.search
    const afterRouteChange = router.onAfterRouteChange ?? router.onAfterRouteChanged
    router.onAfterRouteChange = async (target) => {
        await afterRouteChange?.(target)
        query.value = window.location.search
    }
}

export function useLangs({ correspondingLink = false } = {}) {
    const { site, theme, localeIndex, page, frontmatter, hash } = useData<{
        i18nRouting?: boolean
    }>()
    const localeHome = (key: string) => site.value.locales[key]?.link || (key === 'root' ? '/' : `/${key}/`)
    const currentLang = computed(() => ({
        label: site.value.locales[localeIndex.value]?.label,
        link: localeHome(localeIndex.value),
    }))
    const mounted = ref(false)
    // 水合完成后再使用浏览器中的查询参数和片段。
    onMounted(() => {
        mounted.value = true
    })

    const localeLinks = computed(() => {
        const target = frontmatter.value.languageMenuTarget as LanguageMenuTarget | undefined
        const usePageLink = correspondingLink && theme.value.i18nRouting !== false
        const search = mounted.value ? query.value : ''
        const anchor = mounted.value ? hash.value : ''

        return Object.entries(site.value.locales).flatMap(([key, locale]) => {
            if (key === localeIndex.value) return []
            if (usePageLink && !target && !page.value.isNotFound) return []

            const link = usePageLink && target ? languageMenuHref(target, search, anchor) : localeHome(key) + search
            return { text: locale.label, link }
        })
    })

    return { currentLang, localeLinks }
}
