import { nextTick, onBeforeUnmount, readonly, ref, watch, type HTMLAttributes, type Ref } from 'vue'
import { cancelAnimationFrame, getMutationObserverCtor, requestAnimationFrame } from './env'
import { useLocale } from '../composables/useLocale'
import { TAB_STOPS } from './tab-stops'

const CONTROL_SELECTOR = [
    TAB_STOPS, 'label', 'audio[controls]', 'video[controls]', '[draggable="true"]',
    '[role="button"]', '[role="link"]', '[role="switch"]', '[role="checkbox"]', '[role="radio"]',
    '[role="slider"]', '[role="textbox"]', '[role="combobox"]', '[role="menuitem"]', '[role="tab"]',
].join(', ')
// 主操作位于内容下层，卡片外框代理空白与正文点击，插槽内的控件保持原始命中顺序。
export const cardActionClasses = 'absolute -inset-[var(--brutal-border-width,3px)] -z-1 min-h-0 rounded-[inherit] border-0 p-0'
const PRIMARY_ACTION_SLOT = 'card-primary-action'
const ACTION_SELECTOR = `:scope > [data-slot="${PRIMARY_ACTION_SLOT}"]`

const ACTION_ATTRIBUTES = [
    'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-details', 'aria-keyshortcuts',
    'aria-expanded', 'aria-controls', 'aria-haspopup', 'aria-pressed', 'aria-current',
] as const
export type CardActionAttributes = Pick<HTMLAttributes, typeof ACTION_ATTRIBUTES[number]>

const actionNames = new Set<string>(ACTION_ATTRIBUTES)

export function cardContainerAttrs(attrs: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(attrs).filter(([name]) =>
        !actionNames.has(name) && name !== 'role' && name !== 'tabindex' && name !== 'aria-disabled'))
}

export function cardActionAttrs(attrs: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(attrs).filter(([name]) => actionNames.has(name)))
}

interface CardActivation {
    interactive: () => boolean
    disabled: () => boolean
    activate: (event: KeyboardEvent | MouseEvent) => void
}

function cardCaption(root: HTMLElement) {
    let heading = ''
    function read(node: Node): string {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent?.trim() ?? ''
        if (!(node instanceof Element) || node.matches(CONTROL_SELECTOR)
            || node.matches('[hidden], [aria-hidden="true"], [inert]')) return ''
        const text = node.getAttribute('aria-label') || node.getAttribute('alt')
            || Array.from(node.childNodes, read).filter(Boolean).join(' ')
        if (!heading && node.matches('h1, h2, h3, h4, h5, h6, [role="heading"]')) heading = text
        return text
    }
    const content = Array.from(root.childNodes, read).filter(Boolean).join(' ')
    return heading || content
}

export function useCardActivation(surface: Ref<HTMLElement | null>, options: CardActivation) {
    const { t } = useLocale()
    const caption = ref('')
    const composite = ref(false)
    let spaceTarget: EventTarget | null = null
    let keyboardFrame: number | undefined

    function reset() {
        spaceTarget = null
        if (keyboardFrame !== undefined) cancelAnimationFrame(keyboardFrame)
        keyboardFrame = undefined
    }

    function primary(root: HTMLElement) {
        return root.querySelector<HTMLElement>(ACTION_SELECTOR) ?? root
    }

    function syncControls(root: HTMLElement) {
        const action = primary(root)
        const hasControls = Array.from(root.querySelectorAll(CONTROL_SELECTOR)).some(node => node !== action)
        caption.value = hasControls ? cardCaption(root) : ''
        if (hasControls === composite.value) return
        const doc = root.ownerDocument
        const focused = action === doc.activeElement
        reset()
        composite.value = hasControls
        if (!focused) return
        void nextTick(() => {
            if (!root.isConnected || options.disabled()) return
            if (doc.activeElement === doc.body || doc.activeElement === action) primary(root).focus({ preventScroll: true })
        })
    }

    watch([surface, options.interactive], ([root, interactive], _, onCleanup) => {
        if (!interactive || !root) {
            reset()
            composite.value = false
            return
        }
        syncControls(root)
        const Observer = getMutationObserverCtor()
        if (!Observer) return
        const observer = new Observer(() => syncControls(root))
        observer.observe(root, {
            subtree: true,
            childList: true,
            characterData: true,
            attributeFilter: ['role', 'href', 'contenteditable', 'controls', 'draggable', 'tabindex', 'aria-label', 'aria-hidden', 'alt', 'hidden', 'inert'],
        })
        onCleanup(() => observer.disconnect())
    }, { flush: 'post' })

    watch(options.disabled, reset)
    onBeforeUnmount(reset)

    function targetAttrs() {
        return {
            role: 'button' as const,
            tabindex: options.disabled() ? -1 : 0,
            'aria-disabled': options.disabled() || undefined,
        }
    }

    function surfaceAttrs(attrs: Record<string, unknown> = {}) {
        if (!options.interactive()) return attrs
        if (!composite.value) return { ...attrs, ...targetAttrs() }
        // 交互属性只属于主操作，容器上的 aria-disabled 会同时禁用内部控件的辅助语义。
        return cardContainerAttrs(attrs)
    }

    function actionAttrs(attrs: Record<string, unknown> = {}) {
        const aria = cardActionAttrs(attrs)
        if (!aria['aria-label'] && !aria['aria-labelledby']) aria['aria-label'] = caption.value || t('card.action')
        return { ...aria, ...targetAttrs(), 'data-slot': PRIMARY_ACTION_SLOT }
    }

    function onClick(event: MouseEvent) {
        const root = surface.value
        if (!root || !options.interactive() || options.disabled() || event.defaultPrevented || event.button !== 0) return
        const action = primary(root)
        for (const node of event.composedPath()) {
            if (node === action || node === root) break
            if (node instanceof Element && node.matches(CONTROL_SELECTOR)) return
        }
        const synthesized = event.detail === 0 && keyboardFrame !== undefined
        reset()
        if (!synthesized) options.activate(event)
    }

    function activateKey(event: KeyboardEvent) {
        reset()
        keyboardFrame = requestAnimationFrame(() => { keyboardFrame = undefined })
        options.activate(event)
    }

    function onKeydown(event: KeyboardEvent) {
        const root = surface.value
        if (!root || !options.interactive() || options.disabled() || event.defaultPrevented || event.isComposing) return
        if (event.target !== primary(root) || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        if (event.repeat) return
        if (event.key === 'Enter') activateKey(event)
        else spaceTarget = event.target
    }

    function onKeyup(event: KeyboardEvent) {
        if (event.key !== ' ') return
        const pressed = event.target === spaceTarget
        spaceTarget = null
        if (!pressed || event.defaultPrevented || event.repeat || event.isComposing) return
        if (!options.interactive() || options.disabled()) return
        event.preventDefault()
        activateKey(event)
    }

    return {
        composite: readonly(composite),
        surfaceAttrs,
        actionAttrs,
        listeners: { click: onClick, keydown: onKeydown, keyup: onKeyup, focusout: reset },
    }
}
