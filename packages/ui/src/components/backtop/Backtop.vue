<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed, watch, type ComponentPublicInstance, type CSSProperties } from 'vue'
import { ArrowUp } from '@lucide/vue'
import { useThrottle } from '@/composables/useThrottle'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { cn } from '@/lib/utils'
import { getWindow, getDocument, getMutationObserverCtor } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'
import Button from '../button/Button.vue'
import type { ButtonVariant } from '../button/shared-button-variants'

const { t } = useLocale()
const prefersReducedMotion = useReducedMotion()

interface BacktopProps {
    visibilityHeight?: number
    target?: string | HTMLElement
    right?: number
    bottom?: number
    variant?: ButtonVariant
    class?: string
}

const props = withDefaults(defineProps<BacktopProps>(), {
    visibilityHeight: 200,
    target: undefined,
    right: 40,
    bottom: 40,
    variant: 'primary',
    class: undefined,
})

const emit = defineEmits<{
    (e: 'click', event: MouseEvent): void
}>()

const visible = ref(false)
const renderedButtons = new WeakSet<Node>()
let container: HTMLElement | Window | null = null
let observer: MutationObserver | null = null

// target 模式下按钮 absolute 定位，相对最近的定位祖先（须把组件置于 position: relative 等已定位容器内，
// 否则相对初始包含块定位会错位）；无 target 监听 window 时 fixed 相对视口固定。
const positionClass = computed(() => (props.target ? 'absolute' : 'fixed'))

const styles = computed<CSSProperties>(() => ({
    right: `${props.right}px`,
    bottom: `${props.bottom}px`
}))

const buttonClasses = computed(() =>
    cn(
        positionClass.value,
        'z-floating',
        props.variant === 'primary' && 'bg-brutal-yellow text-brutal-black font-black',
        props.class,
    ),
)

function getScrollContainer(): HTMLElement | Window | null {
    if (!props.target) return getWindow() ?? null
    if (typeof props.target === 'string') {
        const doc = getDocument()
        if (!doc) return null
        try {
            return doc.querySelector(props.target) as HTMLElement | null
        } catch {
            // 非法 CSS 选择器（如未闭合括号）会抛 DOMException，按未匹配处理回退为 null
            return null
        }
    }
    return props.target
}

function handleScroll() {
    if (!container) return
    const win = getWindow()
    const doc = getDocument()
    const scrollTop = (container === win || !('scrollTop' in container))
        ? (win?.scrollY || doc?.documentElement?.scrollTop || doc?.body?.scrollTop || 0)
        : (container as HTMLElement).scrollTop
    visible.value = scrollTop >= props.visibilityHeight
}

const { throttled: throttledScroll, cancel: cancelThrottle } = useThrottle(handleScroll, 100)

function handleClick(event: MouseEvent) {
    emit('click', event)
    const button = event.currentTarget
    if (container && 'ownerDocument' in container && button === container.ownerDocument.activeElement) {
        container.focus({ preventScroll: true })
    }
    scrollToTop()
}

function scrollToTop() {
    if (!container) return
    // Window 与 HTMLElement 的 scrollTo 均接受 ScrollToOptions，无需按实例分支
    container.scrollTo({ top: 0, behavior: prefersReducedMotion.value ? 'instant' : 'smooth' })
}

function unbindContainer(): void {
    if (container) {
        container.removeEventListener('scroll', throttledScroll)
        container = null
    }
}

function stopObserving(): void {
    observer?.disconnect()
    observer = null
}

function syncContainerWithTarget(): void {
    const nextContainer: HTMLElement | Window | null = getScrollContainer()
    if (nextContainer === container) return

    bindContainer(nextContainer)
}

function registerButton(element: Element | ComponentPublicInstance | null) {
    if (element) renderedButtons.add('$el' in element ? element.$el as Node : element)
}

function isInsideRenderedButton(node: Node): boolean {
    for (let current: Node | null = node; current; current = current.parentNode) {
        if (renderedButtons.has(current)) return true
    }
    return false
}

function affectsTargetSelector(record: MutationRecord): boolean {
    if (isInsideRenderedButton(record.target)) return false
    if (record.type === 'attributes') return true
    return [...record.addedNodes, ...record.removedNodes].some(node =>
        node.nodeType !== Node.COMMENT_NODE && !renderedButtons.has(node),
    )
}

function observeDynamicTarget() {
    if (typeof props.target !== 'string') return
    const doc = getDocument()
    const MutationObserverCtor = getMutationObserverCtor()
    if (!doc || !MutationObserverCtor) return
    try {
        doc.querySelector(props.target)
    } catch {
        return
    }
    // 选择器可依赖任意祖先属性。跳过按钮自身的更新，避免其显隐反过来改变匹配结果。
    observer = new MutationObserverCtor((records) => {
        if (records.some(affectsTargetSelector)) syncContainerWithTarget()
    })
    observer.observe(doc, { attributes: true, childList: true, subtree: true })
}

function bindContainer(target: HTMLElement | Window | null = getScrollContainer()): void {
    unbindContainer()
    container = target
    if (container) {
        container.addEventListener('scroll', throttledScroll, { passive: true })
        handleScroll()
    } else {
        visible.value = false
    }
}

onMounted(() => {
    bindContainer()
    observeDynamicTarget()
})

watch(() => props.target, () => {
    stopObserving()
    bindContainer()
    observeDynamicTarget()
})

watch(() => props.visibilityHeight, handleScroll)

onBeforeUnmount(() => {
    unbindContainer()
    stopObserving()
    cancelThrottle()
})
</script>

<template>
    <Transition
        :css="!prefersReducedMotion"
        enter-active-class="transition-all duration-200 ease-out"
        leave-active-class="transition-all duration-200 ease-in"
        enter-from-class="opacity-0 translate-y-4 scale-95"
        leave-to-class="opacity-0 translate-y-4 scale-95"
    >
        <Button
            v-if="visible"
            :ref="registerButton"
            :style="styles"
            :variant="props.variant"
            size="icon"
            :class="buttonClasses"
            :aria-label="t('backtop.backToTop')"
            @click="handleClick"
        >
            <slot>
                <ArrowUp class="w-5 h-5 stroke-[3]" aria-hidden="true" />
            </slot>
        </Button>
    </Transition>
</template>
