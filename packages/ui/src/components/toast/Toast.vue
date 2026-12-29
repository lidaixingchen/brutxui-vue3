<script setup lang="ts">
import { computed, inject, nextTick, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { X, CheckCircle, AlertCircle, AlertTriangle, Info, Zap } from '@lucide/vue'
import { type VariantProps } from 'class-variance-authority'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import Button from '../button/Button.vue'
import { toastVariants } from './toast-variants'
import { getToastAnnouncementRole, toastAnnouncementRevisionsKey } from './useToastAnnouncements'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { DEFAULT_TOAST_DURATION } from '@/lib/defaults'
import { cancelAnimationFrame, requestAnimationFrame } from '@/lib/env'

type ToastVariantProps = VariantProps<typeof toastVariants>

interface ToastProps {
    variant?: NonNullable<ToastVariantProps['variant']>
    size?: NonNullable<ToastVariantProps['size']>
    title?: string
    description?: string
    duration?: number
    pauseOnHover?: boolean
    class?: string
    iconSize?: IconSize
    count?: number
    /** ToastContainer 当前展示轮次，用于续接合并后的提示。 */
    presentationRevision?: symbol
}

const props = withDefaults(defineProps<ToastProps>(), {
    variant: 'default',
    size: 'default',
    title: undefined,
    description: undefined,
    duration: DEFAULT_TOAST_DURATION,
    pauseOnHover: true,
    class: undefined,
    iconSize: 'xl',
    count: 1,
    presentationRevision: undefined,
})

const emit = defineEmits<{ close: [] }>()

const { t } = useLocale()
const root = ref<HTMLElement | null>(null)
const presentationRevision = computed(() => props.presentationRevision ?? props.count)
const state = ref<'visible' | 'leaving' | 'closed'>('visible')
let leaveAttempt: symbol | undefined
let leaveFrame: number | undefined
let previousPageFocus: HTMLElement | undefined
let focusHandoff: { from: HTMLElement; to: Element | null } | undefined
const isPaused = ref(false)
const isHovering = ref(false)
const timer = ref<ReturnType<typeof setTimeout> | undefined>(undefined)
const remainingTime = ref(props.duration)
const progressKey = ref(0)
let startTime = 0

function clearTimer() {
    if (timer.value) {
        clearTimeout(timer.value)
        timer.value = undefined
    }
}

function rememberPageFocus(element: EventTarget | null) {
    if (element instanceof HTMLElement && element !== element.ownerDocument.body && !element.closest('.brutx-toast')) {
        previousPageFocus = element
    }
}

function focusElement(element: HTMLElement | null | undefined) {
    if (!element?.isConnected || element.closest('[inert]') || !element.getClientRects().length) return false
    element.focus({ preventScroll: true })
    return element.ownerDocument.activeElement === element
}

function focusNextToast(element: HTMLElement) {
    const stack = element.closest('[data-brutx-toast-stack]')
    if (!stack) return false
    const items = Array.from(stack.querySelectorAll<HTMLElement>('.brutx-toast'))
        .filter((item) => item.closest('[data-brutx-toast-stack]') === stack)
    const index = items.indexOf(element)
    const candidates = [...items.slice(index + 1), ...items.slice(0, index).reverse()]
    return candidates.some((item) => item.dataset.state === 'visible'
        && focusElement(item.querySelector<HTMLButtonElement>('[data-brutx-toast-close]')))
}

function moveFocusOnLeave(element: HTMLElement) {
    const { ownerDocument } = element
    const active = ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !element.contains(active)) return

    if (!focusNextToast(element) && !focusElement(previousPageFocus)) {
        const main = ownerDocument.querySelector<HTMLElement>('main, [role="main"]')
        if (main && !main.hasAttribute('tabindex')) {
            main.setAttribute('tabindex', '-1')
            if (focusElement(main)) main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true })
            else main.removeAttribute('tabindex')
        } else {
            focusElement(main)
        }
    }
    focusHandoff = { from: active, to: element.contains(ownerDocument.activeElement) ? ownerDocument.body : ownerDocument.activeElement }
}

function cancelLeave() {
    leaveAttempt = undefined
    if (leaveFrame !== undefined) cancelAnimationFrame(leaveFrame)
    leaveFrame = undefined
}

function isAdvancing(motion: Animation) {
    return motion.playState === 'running'
        && motion.playbackRate !== 0
        && Number.isFinite(motion.effect?.getComputedTiming().endTime)
}

async function startLeave() {
    const element = root.value
    if (!element || state.value !== 'visible') return
    clearTimer()

    const timingBeforeLeave = new Map(element.getAnimations?.().map((motion) => [
        motion,
        JSON.stringify(motion.effect?.getTiming()),
    ]))
    const attempt = Symbol()
    leaveAttempt = attempt
    state.value = 'leaving'
    moveFocusOnLeave(element)

    await nextTick()
    if (leaveAttempt !== attempt) return
    // CSS 可以复用原动画并改变时序。与离场无关的既有动画不参与结算。
    const motions = element.getAnimations?.().filter((motion) => isAdvancing(motion)
        && (!timingBeforeLeave.has(motion) || timingBeforeLeave.get(motion) !== JSON.stringify(motion.effect?.getTiming()))
    ) ?? []

    const settle = () => {
        if (leaveAttempt !== attempt) return
        cancelLeave()
        focusHandoff = undefined
        state.value = 'closed'
        emit('close')
    }
    if (!motions.length) {
        settle()
        return
    }

    // 已暂停或停止推进的动画不会兑现 finished。
    const pending = new Set(motions)
    const observe = () => {
        for (const motion of pending) {
            if (!isAdvancing(motion)) pending.delete(motion)
        }
        if (pending.size) leaveFrame = requestAnimationFrame(observe)
        else settle()
    }
    leaveFrame = requestAnimationFrame(observe)
    void Promise.allSettled(motions.map((motion) => motion.finished)).then(settle)
}

function startTimer() {
    startTime = performance.now()
    timer.value = setTimeout(() => {
        startLeave()
    }, remainingTime.value)
}

function pauseTimer() {
    if (state.value !== 'visible' || !timer.value) return
    clearTimeout(timer.value)
    timer.value = undefined
    remainingTime.value -= performance.now() - startTime
    isPaused.value = true
}

function resumeTimer() {
    if (!props.duration) return
    if (state.value !== 'visible' || timer.value) return
    if (remainingTime.value <= 0) {
        startLeave()
        return
    }
    isPaused.value = false
    startTimer()
}

onMounted(() => {
    rememberPageFocus(root.value?.ownerDocument.activeElement ?? null)
    if (props.duration) {
        remainingTime.value = props.duration
        startTimer()
    }
})

watch([presentationRevision, () => props.duration], ([revision, duration], [previousRevision, previousDuration]) => {
    const renewed = typeof revision === 'number' && typeof previousRevision === 'number'
        ? revision > previousRevision
        : revision !== previousRevision
    if (!renewed && duration === previousDuration) return
    if (renewed) {
        cancelLeave()
        state.value = 'visible'
        const handoff = focusHandoff
        focusHandoff = undefined
        if (handoff) {
            void nextTick(() => {
                if (state.value === 'visible' && presentationRevision.value === revision
                    && handoff.from.ownerDocument.activeElement === handoff.to) {
                    focusElement(handoff.from)
                }
            })
        }
    }
    if (state.value !== 'visible') return
    clearTimer()
    remainingTime.value = duration
    progressKey.value++
    isPaused.value = duration > 0 && isHovering.value && props.pauseOnHover
    if (duration > 0 && !isPaused.value) startTimer()
})

watch(() => props.pauseOnHover, (pauseOnHover: boolean): void => {
    if (state.value !== 'visible' || !props.duration) return
    if (isHovering.value && pauseOnHover) {
        pauseTimer()
    } else if (!pauseOnHover) {
        resumeTimer()
    }
})

onBeforeUnmount(() => {
    clearTimer()
    cancelLeave()
})

function onMouseEnter() {
    isHovering.value = true
    if (props.pauseOnHover) pauseTimer()
}

function onMouseLeave() {
    isHovering.value = false
    if (props.pauseOnHover) resumeTimer()
}

function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
        startLeave()
    }
}

const classes = computed(() =>
    cn(
        toastVariants({ variant: props.variant, size: props.size }),
        props.class
    )
)

const iconComponent = computed(() => {
    switch (props.variant) {
        case 'success': return CheckCircle
        case 'error': return AlertCircle
        case 'warning': return AlertTriangle
        case 'info': return Info
        default: return Zap
    }
})

const mainIconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'stroke-[2.5]')
)

const closeIconClasses = cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]')

const managedRevisions = inject(toastAnnouncementRevisionsKey, null)
const stackAnnounces = computed(() => props.presentationRevision !== undefined
    && managedRevisions?.value.has(props.presentationRevision))
const toastAttrs = computed(() => {
    const role = stackAnnounces.value ? 'group' : getToastAnnouncementRole(props.variant)
    return {
        'data-state': state.value,
        inert: state.value !== 'visible',
        role,
        'aria-live': role === 'group' ? undefined : role === 'alert' ? 'assertive' : 'polite',
    } satisfies NativeElementAttributes
})

const progressBarStyle = computed(() => ({
    animationDuration: `${Math.max(props.duration, 0)}ms`,
    animationPlayState: isPaused.value ? ('paused' as const) : ('running' as const),
}))
</script>

<template>
    <div
        v-show="state !== 'closed'"
        ref="root"
        v-bind="toastAttrs"
        class="brutx-toast"
        :class="classes"
        tabindex="0"
        @focusin="rememberPageFocus($event.relatedTarget)"
        @mouseenter="onMouseEnter"
        @mouseleave="onMouseLeave"
        @keydown="onKeydown"
    >
        <div v-if="duration" class="absolute top-0 left-0 right-0 h-1 overflow-hidden" aria-hidden="true">
            <div
                :key="progressKey"
                class="h-full bg-current animate-nb-shrink"
                :style="progressBarStyle"
            />
        </div>

        <div class="flex items-start gap-4 p-4 pt-5">
            <div class="flex-shrink-0 mt-0.5">
                <component :is="iconComponent" :class="mainIconClasses" />
            </div>

            <div class="flex-1 min-w-0 break-words">
                <p v-if="title" class="font-black text-base leading-tight">
                    {{ title }}{{ count && count > 1 ? ` (${count})` : '' }}
                </p>
                <p v-else-if="count && count > 1" class="font-black text-base leading-tight">
                    ({{ count }})
                </p>
                <p v-if="description" class="font-medium text-sm mt-1 leading-snug">
                    {{ description }}
                </p>
                <slot />
            </div>

            <Button
                v-bind="{ 'data-brutx-toast-close': '' }"
                variant="default"
                size="icon"
                class="h-8 w-8 shrink-0"
                :aria-label="t('toast.close')"
                @click="startLeave"
            >
                <X :class="closeIconClasses" aria-hidden="true" />
            </Button>
        </div>
    </div>
</template>

<style scoped>
.brutx-toast {
    transition-property: opacity, transform;
    transition-duration: var(--brutal-toast-enter-duration, 150ms);
    transition-timing-function: ease-out;
}

@starting-style {
    .brutx-toast[data-state="visible"] {
        opacity: 0;
        transform: translateX(100%);
    }
}

.brutx-toast[data-state="leaving"],
.brutx-toast[data-state="closed"] {
    opacity: 0;
    transform: translateX(100%);
    transition-duration: var(--brutal-toast-exit-duration, 150ms);
}

@media (prefers-reduced-motion: reduce) {
    html:not([data-allow-motion="true"]) .brutx-toast {
        transition: none !important;
        animation: none !important;
    }
}
</style>
