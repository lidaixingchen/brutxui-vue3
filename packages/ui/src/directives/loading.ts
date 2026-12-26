import { createVNode, render, type AppContext, type Directive, type DirectiveBinding } from 'vue'
import { isClient, getComputedStyle } from '../lib/env'
import { isolateLocalInteraction } from '../lib/interaction-isolation'
import { loadingTextClasses } from '../components/loading/loading-variants'
import Spinner from '../components/spinner/Spinner.vue'

interface LoadingEl extends HTMLElement {
    _loading?: {
        mask: HTMLDivElement
        originalPosition: string
        hasInlinePosition: boolean
        textSpan?: HTMLSpanElement
        releaseInteraction?: () => void
    }
}

function updateIndicator(el: LoadingEl, binding: DirectiveBinding<boolean>) {
    const state = el._loading
    if (!state) return
    const { mask } = state
    const text = el.getAttribute('element-loading-text') || el.getAttribute('loading-text') || undefined
    const spinner = createVNode(Spinner, { size: 'lg', label: text })
    const host = binding.instance?.$
    if (host) {
        // 指令单独渲染的根节点从宿主的局部注入链读取语言及回退配置。
        const { provides } = host as typeof host & Pick<AppContext, 'provides'>
        spinner.appContext = { ...host.appContext, provides }
    }
    render(spinner, mask)
    if (text) {
        if (!state.textSpan) {
            state.textSpan = el.ownerDocument.createElement('span')
            state.textSpan.className = loadingTextClasses
            mask.appendChild(state.textSpan)
        }
        state.textSpan.textContent = text
    } else {
        state.textSpan?.remove()
        state.textSpan = undefined
    }

    mask.style.display = binding.value ? 'flex' : 'none'
    togglePosition(el, binding.value)
    if (binding.value) {
        state.releaseInteraction ??= isolateLocalInteraction(el, mask)
    } else {
        state.releaseInteraction?.()
        state.releaseInteraction = undefined
    }
}

export const vLoading: Directive<LoadingEl, boolean> & { getSSRProps?: () => Record<string, unknown> } = {
    mounted(el, binding) {
        if (!isClient) return
        const mask = el.ownerDocument.createElement('div')
        mask.className = 'absolute inset-0 z-loading flex flex-col items-center-safe justify-center-safe gap-3 overflow-auto bg-[var(--brutal-loading-mask-bg,#fff)]/80 p-3 text-center select-none'
        const originalPosition = el.style.position
        el._loading = { mask, originalPosition, hasInlinePosition: originalPosition !== '' }
        el.appendChild(mask)
        updateIndicator(el, binding)
    },
    updated: updateIndicator,
    unmounted(el) {
        if (!el._loading) return
        const { mask, releaseInteraction } = el._loading
        releaseInteraction?.()
        togglePosition(el, false)
        render(null, mask)
        mask.remove()
        delete el._loading
    },
    getSSRProps() {
        return {}
    },
}

function togglePosition(el: LoadingEl, loading: boolean) {
    if (!el._loading) return

    if (loading) {
        const currentPosition = getComputedStyle(el)?.position
        if (currentPosition === 'static' || currentPosition === '') {
            el.style.position = 'relative'
        }
    } else {
        const { originalPosition, hasInlinePosition } = el._loading
        if (hasInlinePosition && originalPosition) {
            // 原本有内联定位：还原内联值
            el.style.position = originalPosition
        } else {
            // 原本无内联定位：移除加载期间写入的内联值，交由样式表控制
            el.style.removeProperty('position')
        }
    }
}
