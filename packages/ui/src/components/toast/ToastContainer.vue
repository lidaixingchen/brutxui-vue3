<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { cn } from '@/lib/utils'
import { DEFAULT_TOAST_MAX_VISIBLE, DEFAULT_TOAST_GAP_PX } from '@/lib/defaults'
import { getToastPresentations, useToast, type ToastItem, type ToastPosition, type ToastStackOptions } from '@/composables/useToast'
import { useLocale } from '@/composables/useLocale'
import Toast from './Toast.vue'
import { useToastAnnouncements } from './useToastAnnouncements'

const { t } = useLocale()
const { toasts, removeToast } = useToast()

interface RenderedToast {
    readonly toast: Readonly<ToastItem>
    readonly key: symbol
    readonly revision: symbol
    readonly close: () => void
}

defineSlots<{
    /** 自定义提示列表，可使用当前展示的 key、revision 和 close 管理离场。 */
    default?: (props: { toasts: readonly RenderedToast[] }) => unknown
}>()

const presentations = getToastPresentations(toasts)
const renderedToasts = shallowRef<readonly RenderedToast[]>([])
const { statusAnnouncements, alertAnnouncements } = useToastAnnouncements(renderedToasts)
let closeByRevision = new Map<symbol, () => void>()

function readRevision(key: symbol) {
    return presentations.value.find((entry) => entry.key === key)?.revision
}

// 同步记录外部队列在同一批渲染期间发出的每次计数变化。
watch(presentations, (items) => {
    const nextClosers = new Map<symbol, () => void>()
    const entries = items.map(({ id, toast, key, revision }) => {
        const close = closeByRevision.get(revision) ?? (() => {
            if (readRevision(key) === revision) removeToast(id)
        })
        nextClosers.set(revision, close)
        return { toast, key, revision, close }
    })
    closeByRevision = nextClosers
    renderedToasts.value = entries
}, { immediate: true, flush: 'sync' })

const DEFAULT_EXPAND_DIRECTION: ToastStackOptions['expandDirection'] = 'down'

interface ToastContainerProps {
    position?: ToastPosition
    stack?: ToastStackOptions
    class?: string
}

const props = withDefaults(defineProps<ToastContainerProps>(), {
    position: 'bottom-right',
    stack: () => ({
        maxVisible: DEFAULT_TOAST_MAX_VISIBLE,
        gap: DEFAULT_TOAST_GAP_PX,
        expandDirection: DEFAULT_EXPAND_DIRECTION,
    }),
    class: undefined,
})

type PositionKey = NonNullable<Extract<ToastPosition, string>>

const positionMap: Record<PositionKey, string> = {
    'top-left': 'top-2 left-2 md:top-4 md:left-4 items-start',
    'top-center': 'top-2 md:top-4 left-1/2 -translate-x-1/2 items-center',
    'top-right': 'top-2 right-2 md:top-4 md:right-4 items-end',
    'bottom-left': 'bottom-2 left-2 md:bottom-4 md:left-4 items-start',
    'bottom-center': 'bottom-2 md:bottom-4 left-1/2 -translate-x-1/2 items-center',
    'bottom-right': 'bottom-2 right-2 md:bottom-4 md:right-4 items-end',
}

const positionClasses = computed(() => {
    if (typeof props.position === 'string' && props.position in positionMap) {
        return positionMap[props.position]
    }
    return ''
})

const positionStyle = computed(() => {
    if (props.position && typeof props.position === 'object') {
        const { x, y, anchor = 'top-left' } = props.position
        const style: Record<string, string> = {}
        const validX = Number.isFinite(x) ? `${x}px` : '0px'
        const validY = Number.isFinite(y) ? `${y}px` : '0px'

        switch (anchor) {
            case 'top-left':
                style.left = validX
                style.top = validY
                break
            case 'top-right':
                style.right = validX
                style.top = validY
                break
            case 'bottom-left':
                style.left = validX
                style.bottom = validY
                break
            case 'bottom-right':
                style.right = validX
                style.bottom = validY
                break
        }

        return style
    }
    return {}
})

const gap = computed(() => Math.max(0, props.stack?.gap ?? DEFAULT_TOAST_GAP_PX))
const expandDirection = computed(() => {
    const value = props.stack?.expandDirection ?? 'down'
    return ['up', 'down'].includes(value) ? value : 'down'
})

const layoutClasses = computed(() => typeof props.position === 'object'
    ? 'p-4 max-h-[calc(100dvh-2rem)]'
    : 'p-2 md:p-4 max-h-[calc(100dvh-1rem)] md:max-h-[calc(100dvh-2rem)]')

const classes = computed(() =>
    cn(
        'fixed z-toast flex flex-col pointer-events-none overflow-x-hidden overflow-y-auto',
        layoutClasses.value,
        expandDirection.value === 'up' ? 'flex-col-reverse' : 'flex-col',
        positionClasses.value,
        props.class
    )
)

const gapStyle = computed(() => ({
    gap: `${gap.value}px`,
}))

const maxVisible = computed(() => {
    const configured = props.stack?.maxVisible
    if (typeof configured === 'number' && Number.isFinite(configured)) {
        return Math.max(1, Math.floor(configured))
    }
    return DEFAULT_TOAST_MAX_VISIBLE
})

watch(
    [() => toasts.value.length, maxVisible],
    ([newLength, maxVal]) => {
        if (maxVal > 0 && newLength > maxVal) {
            const overflowCount = newLength - maxVal
            const toRemove = toasts.value.slice(0, overflowCount)
            toRemove.forEach((toast) => {
                removeToast(toast.id)
            })
        }
    },
    { immediate: true }
)
</script>

<template>
    <div
        v-bind="{ 'data-brutx-toast-stack': '' }"
        :class="classes"
        :style="{ ...positionStyle, ...gapStyle }"
        role="region"
        :aria-label="t('toast.container')"
    >
        <div role="status" aria-atomic="false" aria-relevant="additions" class="sr-only">
            <div v-for="announcement in statusAnnouncements" :key="announcement.id">{{ announcement.text }}</div>
        </div>
        <div role="alert" aria-atomic="false" aria-relevant="additions" class="sr-only">
            <div v-for="announcement in alertAnnouncements" :key="announcement.id">{{ announcement.text }}</div>
        </div>
        <slot :toasts="renderedToasts">
            <Toast
                v-for="{ toast, key, revision, close } in renderedToasts"
                :key="key"
                :variant="toast.variant"
                :size="toast.size"
                :title="toast.title"
                :description="toast.description"
                :duration="toast.duration"
                :count="toast.count"
                :presentation-revision="revision"
                @close="close"
            />
        </slot>
    </div>
</template>
