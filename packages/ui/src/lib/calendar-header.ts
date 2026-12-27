import { computed } from 'vue'
import { useLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { zhCN } from '@/locales/zh-CN'
import './calendar-header.css'

export function useCalendarHeaderLabels(getLocale?: () => string | undefined) {
    const { locale, t } = useLocale()

    return computed(() => {
        const language = getLocale?.()?.split('-')[0]?.toLowerCase()
        const activeLanguage = locale.value.code?.split('-')[0]?.toLowerCase()
        if (language && language !== activeLanguage) {
            if (language === 'en') return { ...en.calendar, previousYear: en.datePicker.previousYear, nextYear: en.datePicker.nextYear }
            if (language === 'zh') return { ...zhCN.calendar, previousYear: zhCN.datePicker.previousYear, nextYear: zhCN.datePicker.nextYear }
        }
        return {
            previousMonth: t('calendar.previousMonth'),
            nextMonth: t('calendar.nextMonth'),
            previousYear: t('datePicker.previousYear'),
            nextYear: t('datePicker.nextYear'),
        }
    })
}

export function handleCalendarHeaderKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    if (!(event.target instanceof Element) || !event.target.matches('button.vc-arrow:is(.vc-prev, .vc-next)')) return
    // 翻月按钮用原生键盘激活产生的 click 执行翻页。
    event.stopPropagation()
}

export function hideDepartingCalendarPages(container: HTMLElement | undefined | null) {
    // 转场同时渲染两组日期，退出中的页面退出 Tab 顺序并从无障碍树移除。
    const pages = container?.querySelectorAll<HTMLElement>(':scope > .vc-pane-container > .vc-pane-layout[class*="-leave-active"]')
    pages?.forEach(page => { page.inert = true })
}
