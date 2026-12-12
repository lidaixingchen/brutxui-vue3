import { computed, onBeforeUnmount, onMounted, provide, readonly, ref, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import type { ToastItem } from '@/composables/useToast'
import { cancelAnimationFrame, requestAnimationFrame } from '@/lib/env'

export const toastAnnouncementRevisionsKey: InjectionKey<Readonly<Ref<ReadonlySet<symbol>>>> = Symbol('toastAnnouncementRevisions')

interface ToastPresentation {
    readonly toast: Readonly<ToastItem>
    readonly key: symbol
    readonly revision: symbol
}

type AnnouncementRole = 'status' | 'alert'

interface Announcement {
    readonly key: symbol
    readonly revision: symbol
    readonly id: symbol
    readonly role: AnnouncementRole
    readonly text: string
}

export function getToastAnnouncementRole(variant: ToastItem['variant']): AnnouncementRole {
    return variant === 'error' || variant === 'warning' ? 'alert' : 'status'
}

function getAnnouncementText(toast: Readonly<ToastItem>): string {
    if (!toast.title?.trim() && !toast.description?.trim()) return ''
    const count = toast.count && toast.count > 1 ? `(${toast.count})` : undefined
    return [toast.title, count, toast.description].filter(Boolean).join(' ')
}

export function useToastAnnouncements(items: Readonly<Ref<readonly ToastPresentation[]>>) {
    const statusAnnouncements = shallowRef<readonly Announcement[]>([])
    const alertAnnouncements = shallowRef<readonly Announcement[]>([])
    const ready = ref(false)
    let frame = 0
    let previous = new Map<symbol, Announcement>()

    provide(toastAnnouncementRevisionsKey, computed(() => new Set(
        items.value.filter(({ toast }) => getAnnouncementText(toast)).map(({ revision }) => revision),
    )))

    onMounted(() => {
        // 实时区域先进入无障碍树，再写入首次通知。
        frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => { ready.value = true })
        })
    })
    onBeforeUnmount(() => cancelAnimationFrame(frame))

    watch([ready, items], ([isReady, presentations]) => {
        if (!isReady) return
        const current = new Map<symbol, Announcement>()
        const updates: Record<AnnouncementRole, Announcement[]> = { status: [], alert: [] }
        for (const { toast, key, revision } of presentations) {
            const text = getAnnouncementText(toast)
            if (!text) continue
            const role = getToastAnnouncementRole(toast.variant)
            const existing = previous.get(key)
            if (existing && existing.revision === revision && existing.text === text && existing.role === role) {
                current.set(key, existing)
            } else {
                const announcement = { key, revision, id: Symbol(), role, text }
                current.set(key, announcement)
                updates[role].push(announcement)
            }
        }
        statusAnnouncements.value = [
            ...statusAnnouncements.value.filter((entry) => current.get(entry.key) === entry),
            ...updates.status,
        ]
        alertAnnouncements.value = [
            ...alertAnnouncements.value.filter((entry) => current.get(entry.key) === entry),
            ...updates.alert,
        ]
        previous = current
    }, { flush: 'post' })

    return { statusAnnouncements: readonly(statusAnnouncements), alertAnnouncements: readonly(alertAnnouncements) }
}
