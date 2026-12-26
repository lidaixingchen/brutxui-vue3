import { useData, withBase } from 'vitepress'
import { docsPagePath } from '@/site-translations'
import { useI18n } from './i18n'

export function useDocsHref() {
    const { isEn } = useI18n()
    const { site } = useData()
    return (page: string) => withBase(docsPagePath(
        `${isEn.value ? 'en/' : ''}${page}.md`,
        site.value.cleanUrls,
    ))
}
