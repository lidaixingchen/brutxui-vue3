import {
    computed,
    inject,
    nextTick,
    onBeforeUnmount,
    onMounted,
    onUpdated,
    provide,
    shallowRef,
    toRef,
    watch,
    watchPostEffect,
    type ComputedRef,
    type InjectionKey,
    type Ref,
    type ShallowRef,
    type StyleValue,
} from 'vue'
import { getComputedStyle, getDocument, getMutationObserverCtor, observeViewportResize } from './env'
import { usePortalThemeInheritance } from './portal-theme'
import { useFloatingSide, type FloatingPosition } from './floating-side'
import { injectDialogRootContext, useForwardExpose } from 'reka-ui'
import { DEFAULT_OVERLAY_Z_INDEX, OVERLAY_Z_INDEX_STEP } from './defaults'
import {
    addActiveModalLayer,
    associateModalSurface,
    belongsToModalLayer,
    getHighestModalLayer,
    imperativeOverlayContextKey,
    nextModalLayerOrder,
    readHighestModalLayer,
    releaseModalSurface,
    type ActiveModalLayer,
} from './modal-layer-stack'

type ModalLayerToken = 'dialog'
type FloatingLayerToken = 'dropdown' | 'popover' | 'tooltip'

const FLOATING_LAYER_TOKENS: readonly FloatingLayerToken[] = ['dropdown', 'popover', 'tooltip']
const MINIMUM_OVERLAY_LAYER_INCREMENT = 1
const EMPTY_STYLE: StyleValue = Object.freeze({})

interface ModalLayerContext {
    element: ShallowRef<HTMLElement | null>
    zIndex: ShallowRef<number | null>
    revision: ShallowRef<number>
    activeLayer: ActiveModalLayer
    style: ComputedRef<StyleValue>
    overlayStyle: ComputedRef<StyleValue>
    deferred: ComputedRef<boolean>
    attach: (value: unknown) => void
}

interface ModalOverlayLayer {
    readonly element: ComputedRef<HTMLElement | null>
    readonly invokingElement: HTMLElement | null
    style: ComputedRef<StyleValue>
    overlayStyle: ComputedRef<StyleValue>
    deferred: ComputedRef<boolean>
    ref: (value: unknown) => void
    restoreFocus: (event: Event) => void
}

interface ModalOverlayOptions {
    root?: { open: Readonly<Ref<boolean>>; modal: boolean }
    zIndex?: Readonly<Ref<number | undefined>>
}

interface FloatingOverlayOptions {
    anchor: (content: HTMLElement | null) => HTMLElement | null | undefined
    open?: Readonly<Ref<boolean>>
    itemAligned?: () => boolean
    position?: () => FloatingPosition
}

const modalLayerKey: InjectionKey<ModalLayerContext> = Symbol('BrutxModalLayer')

const touchLayerCounts = new WeakMap<HTMLElement, number>()
const allowTouchClick = () => undefined

// WebKit 轻触普通元素时需要祖先上的点击监听才能生成原生 click。
// Reka 在 click 到达后判定外部轻触，从而区分滚动、取消手势和可阻止的关闭。
function useTouchOutsideClick(element: ShallowRef<HTMLElement | null>, isOpen: () => boolean): void {
    watch(() => isOpen() ? element.value?.ownerDocument.documentElement : undefined, (root, _, onCleanup) => {
        if (!root || (!root.ownerDocument.defaultView?.navigator.maxTouchPoints && !('ontouchstart' in root))) return

        const count = touchLayerCounts.get(root) ?? 0
        if (!count) root.addEventListener('click', allowTouchClick, { passive: true })
        touchLayerCounts.set(root, count + 1)
        onCleanup(() => {
            const remaining = touchLayerCounts.get(root)! - 1
            if (remaining) {
                touchLayerCounts.set(root, remaining)
            } else {
                root.removeEventListener('click', allowTouchClick)
                touchLayerCounts.delete(root)
            }
        })
    }, { flush: 'post' })
}

function layerStyle(token: ModalLayerToken | FloatingLayerToken, value: number): StyleValue {
    return { [`--z-index-${token}`]: value }
}

function resolveHTMLElement(value: unknown): HTMLElement | null {
    if (typeof Event !== 'undefined' && value instanceof Event) {
        return resolveHTMLElement(value.target)
    }
    if (isHTMLElement(value)) {
        return value
    }

    if (value && typeof value === 'object' && '$el' in value) {
        const root = (value as { $el?: HTMLElement | CharacterData }).$el
        // Fragment 的文本锚点后可跟随根元素，Presence 注释只表示空内容。
        const element = isHTMLElement(root)
            ? root : root?.nodeName === '#text' ? root.nextElementSibling : null
        return isHTMLElement(element) ? element : null
    }

    return null
}

function isHTMLElement(value: unknown): value is HTMLElement {
    if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) return true
    if (!value || typeof value !== 'object' || !('ownerDocument' in value)) return false
    const ElementCtor = (value.ownerDocument as Document | null)?.defaultView?.HTMLElement
    return Boolean(ElementCtor && value instanceof ElementCtor)
}

function readZIndex(element: HTMLElement): number | null {
    const computed = element.ownerDocument.defaultView?.getComputedStyle(element).zIndex
    const value = computed ? Number(computed) : Number.NaN
    return Number.isFinite(value) ? value : null
}

function readLayerToken(element: HTMLElement, token: ModalLayerToken | FloatingLayerToken): number | null {
    const probe = element.ownerDocument.createElement('span')
    probe.style.position = 'absolute'
    probe.style.zIndex = `var(--z-index-${token})`
    element.appendChild(probe)

    const value = readZIndex(probe)
    probe.remove()

    return value
}

function readModalLayerIncrement(element: HTMLElement): number | null {
    const dialogLayer = readLayerToken(element, 'dialog')
    const floatingLayers = FLOATING_LAYER_TOKENS.map(token => readLayerToken(element, token))

    if (dialogLayer === null || floatingLayers.some(layer => layer === null)) {
        return null
    }

    const numericFloatingLayers = floatingLayers.filter((layer): layer is number => layer !== null)
    const highestFloatingLayer = Math.max(...numericFloatingLayers)

    // z-index 使用整数层级；语义令牌间距不足时仍需跨过一个可见层级。
    return Math.max(MINIMUM_OVERLAY_LAYER_INCREMENT, dialogLayer - highestFloatingLayer)
}

function createModalLayerContext(
    parentLayer: ModalLayerContext | null,
    isOpen: () => boolean,
    isActive: () => boolean,
    imperativeOrder: number | undefined,
    explicitZIndex?: Readonly<Ref<number | undefined>>,
): ModalLayerContext {
    const element = shallowRef<HTMLElement | null>(null)
    useTouchOutsideClick(element, isOpen)
    const zIndex = shallowRef<number | null>(null)
    const baseZIndex = shallowRef<number | null>(null)
    const revision = shallowRef(0)
    let observer: MutationObserver | null = null
    let stopViewportObservation: (() => void) | null = null
    let observedPath: Element[] = []
    let tokenValues: Array<number | null> = []
    const activeDocument = shallowRef<Document>()
    let releaseModalLayer: (() => void) | undefined
    let order = imperativeOrder ?? nextModalLayerOrder()

    const activeLayer: ActiveModalLayer = {
        parent: parentLayer?.activeLayer,
        readOrder: () => order,
        readZIndex: () => zIndex.value,
        readElement: () => element.value,
    }

    const syncRegistration = (): void => {
        const currentElement = element.value
        const owner = isActive() && currentElement?.isConnected ? currentElement.ownerDocument : undefined
        if (activeDocument.value === owner) return

        releaseModalLayer?.()
        releaseModalLayer = owner && addActiveModalLayer(owner, activeLayer)
        activeDocument.value = owner
    }

    const refresh = (): void => {
        const currentElement = element.value
        const nextZIndex = currentElement?.isConnected ? readZIndex(currentElement) : null
        const nextTokenValues = currentElement?.isConnected
            ? ['dialog' as const, ...FLOATING_LAYER_TOKENS].map(token => readLayerToken(currentElement, token))
            : []

        if (zIndex.value !== nextZIndex) {
            zIndex.value = nextZIndex
        }
        const host = currentElement?.parentElement
        baseZIndex.value = host?.isConnected ? readLayerToken(host, 'dialog') : null
        if (nextTokenValues.length !== tokenValues.length
            || nextTokenValues.some((value, index) => value !== tokenValues[index])) {
            tokenValues = nextTokenValues
            revision.value += 1
        }
        syncRegistration()
    }

    const readPath = (currentElement: HTMLElement): Element[] => {
        const path: Element[] = []
        let current: Element | null = currentElement

        while (current) {
            path.push(current)
            current = current.parentElement
        }

        return path
    }

    const samePath = (left: Element[], right: Element[]): boolean =>
        left.length === right.length && left.every((elementAtIndex, index) => elementAtIndex === right[index])

    const observeElement = (): void => {
        const currentElement = element.value
        observer?.disconnect()
        observer = null
        stopViewportObservation?.()
        stopViewportObservation = currentElement
            ? observeViewportResize(currentElement, refresh)
            : null
        observedPath = currentElement ? readPath(currentElement) : []

        const Observer = getMutationObserverCtor()
        if (currentElement && Observer) {
            observer = new Observer((records) => {
                const nextPath = element.value ? readPath(element.value) : []
                if (!samePath(observedPath, nextPath)) {
                    observeElement()
                    return
                }

                if (records.some(record => record.type === 'attributes')) {
                    refresh()
                }
            })

            for (const pathElement of observedPath) {
                observer.observe(pathElement, {
                    attributes: true,
                    attributeFilter: ['class', 'style'],
                    childList: true,
                })
            }
        }

        refresh()
    }

    const style = computed<StyleValue>((previous) => {
        if (!isOpen() && previous) return previous
        const owner = activeDocument.value
        const highest = owner ? readHighestModalLayer(owner, activeLayer) : null
        let layer = highest === null ? null : highest + OVERLAY_Z_INDEX_STEP

        if (parentLayer) {
            void parentLayer.revision.value
            const parentZIndex = parentLayer.zIndex.value
            const parentElement = parentLayer.element.value
            if (parentZIndex !== null && parentElement && (!owner || parentElement.ownerDocument === owner)) {
                const increment = readModalLayerIncrement(parentElement)
                if (increment !== null) layer = Math.max(layer ?? -Infinity, parentZIndex + increment)
            }
        }

        if (layer === null && imperativeOrder === undefined) return EMPTY_STYLE

        return layerStyle('dialog', Math.max(layer ?? -Infinity, baseZIndex.value ?? DEFAULT_OVERLAY_Z_INDEX))
    })

    const overlayStyle = computed<StyleValue>(() => {
        const modalZIndex = zIndex.value
        return modalZIndex === null ? EMPTY_STYLE : layerStyle('dialog', modalZIndex)
    })

    // 位于较高模态之后的显式低层保留绘制，由栈顶空出交互时再挂载 Reka 焦点域。
    const deferred = computed<boolean>((previous) => {
        if (!isOpen()) return previous ?? false
        const requestedZIndex = explicitZIndex?.value
        const owner = activeDocument.value ?? getDocument()
        if (!isActive() || !owner || requestedZIndex === undefined) return false

        const highest = getHighestModalLayer(owner, previous ? undefined : activeLayer)
        const highestValue = highest?.readZIndex()
        const actualZIndex = zIndex.value ?? requestedZIndex
        return highest !== activeLayer && highestValue != null
            && (previous ? actualZIndex <= highestValue : actualZIndex < highestValue)
    })

    const attachElement = (nextElement: HTMLElement | null): void => {
        if (element.value === nextElement) return
        if (element.value) releaseModalSurface(element.value, activeLayer)
        element.value = nextElement
        if (nextElement) associateModalSurface(nextElement, activeLayer)
        observeElement()
    }

    const context: ModalLayerContext = {
        element,
        zIndex,
        revision,
        activeLayer,
        style,
        overlayStyle,
        deferred,
        attach: (value: unknown) => {
            const nextElement = resolveHTMLElement(value)
            if (nextElement) {
                attachElement(nextElement)
            } else if (value === null) {
                const previous = element.value
                void nextTick(() => {
                    if (element.value === previous && !previous?.isConnected) attachElement(null)
                })
            }
        },
    }

    onMounted(observeElement)
    watch(isActive, (active) => {
        if (active) order = nextModalLayerOrder()
        syncRegistration()
    }, { flush: 'sync' })
    onBeforeUnmount(() => {
        releaseModalLayer?.()
        if (element.value) releaseModalSurface(element.value, activeLayer)
        observer?.disconnect()
        stopViewportObservation?.()
    })

    return context
}

/** 为模态内容记录实际绘制层级，使 Teleport 后代可依据所属内容派生相对层级。 */
export function useModalOverlayLayer({ root, zIndex }: ModalOverlayOptions = {}): ModalOverlayLayer {
    const dialog = injectDialogRootContext(null)
    const parentLayer = inject(modalLayerKey, null)
    const imperative = parentLayer ? null : inject(imperativeOverlayContextKey, null)
    const anchor = imperative?.anchor
    const isOpen = () => root?.open.value ?? dialog?.open.value ?? true
    const isActive = () => isOpen() && (root?.modal ?? dialog?.modal.value ?? true)
    const modalLayer = createModalLayerContext(parentLayer, isOpen, isActive, imperative?.order, zIndex)

    provide(modalLayerKey, modalLayer)

    return {
        element: computed(() => modalLayer.element.value),
        invokingElement: anchor ?? null,
        style: modalLayer.style,
        overlayStyle: modalLayer.overlayStyle,
        deferred: modalLayer.deferred,
        ref: modalLayer.attach,
        restoreFocus: (event) => {
            if (event.defaultPrevented || !anchor) return
            event.preventDefault()
            void nextTick(() => {
                const document = anchor.ownerDocument
                const top = getHighestModalLayer(document)
                if (anchor.isConnected && (!top || belongsToModalLayer(anchor, top))) {
                    anchor.focus({ preventScroll: true })
                    if (document.activeElement === anchor) return
                }
                if (top && (!document.activeElement || !belongsToModalLayer(document.activeElement, top))) {
                    top.readElement?.()?.focus({ preventScroll: true })
                }
            })
        },
    }
}

export function useCurrentModalOverlayLayerStyle(): ComputedRef<StyleValue> {
    const modalLayer = inject(modalLayerKey, null)

    return computed(() => {
        if (!modalLayer) {
            return EMPTY_STYLE
        }

        return modalLayer.overlayStyle.value
    })
}

export function useFloatingOverlay(
    token: FloatingLayerToken,
    { anchor, open, itemAligned, position }: FloatingOverlayOptions,
): {
    style: ComputedRef<StyleValue>
    ref: ReturnType<typeof useForwardExpose>['forwardRef']
    side?: ComputedRef<FloatingPosition['side']>
    element: ComputedRef<HTMLElement | null>
} {
    const placement = position && open ? useFloatingSide(position, open, token === 'tooltip' ? 'top' : 'bottom') : undefined
    const modalLayer = inject(modalLayerKey, null)
    const { forwardRef, currentRef } = useForwardExpose()
    const currentElement = shallowRef<HTMLElement | null>(null)
    if (open) useTouchOutsideClick(currentElement, () => open.value)
    let elementObserver: MutationObserver | null = null
    let elementParents: Node[] = []

    const syncElement = (): void => {
        const isOpen = open?.value
        const reference = currentRef.value
        const root = reference && '$el' in reference
            ? reference.$el as Node | undefined
            : reference
        const rootElement = resolveHTMLElement(reference)
        const nextElement = rootElement?.matches('[data-reka-popper-content-wrapper]')
            ? resolveHTMLElement(rootElement.firstElementChild)
            : rootElement
        if (currentElement.value !== nextElement) {
            if (modalLayer) {
                if (currentElement.value) releaseModalSurface(currentElement.value, modalLayer.activeLayer)
                if (nextElement) associateModalSurface(nextElement, modalLayer.activeLayer)
            }
            currentElement.value = nextElement
        }

        const parents = new Set<Node>()
        if (isOpen !== false || nextElement?.isConnected) {
            if (root?.parentNode) parents.add(root.parentNode)
            const positionerParent = nextElement?.closest('[data-reka-popper-content-wrapper]')?.parentNode
            if (positionerParent) parents.add(positionerParent)
        }
        const nextParents = [...parents]
        if (elementParents.length === nextParents.length
            && elementParents.every((parent, index) => parent === nextParents[index])) return

        elementObserver?.disconnect()
        elementParents = nextParents
        const Observer = getMutationObserverCtor()
        elementObserver = Observer ? new Observer(syncElement) : null
        for (const parent of elementParents) elementObserver?.observe(parent, { childList: true })
    }

    // Presence 可在原语实例保持不变时替换内容节点，观察所属挂载容器以同步实际元素。
    watchPostEffect(syncElement)
    onMounted(syncElement)
    onUpdated(syncElement)
    let observedElement: HTMLElement | null = null
    let observer: MutationObserver | null = null
    let stopViewportObservation: (() => void) | null = null

    const style = computed(() => {
        if (!modalLayer) {
            return EMPTY_STYLE
        }

        void modalLayer.revision.value
        const parentZIndex = modalLayer.zIndex.value
        const parentElement = modalLayer.element.value

        if (parentZIndex === null || !parentElement) {
            return EMPTY_STYLE
        }

        const tokenValue = readLayerToken(parentElement, token)
        if (tokenValue === null) {
            return EMPTY_STYLE
        }

        return layerStyle(token, parentZIndex + Math.max(MINIMUM_OVERLAY_LAYER_INCREMENT, tokenValue))
    })

    const syncPositionerLayer = (): void => {
        void style.value
        const root = currentElement.value
        let positioner = root?.closest<HTMLElement>('[data-reka-popper-content-wrapper]')
        let element = root === positioner ? resolveHTMLElement(positioner?.firstElementChild) : root
        if (!positioner && root && itemAligned?.()) {
            element = root.getAttribute('role') === 'listbox'
                ? root : root.querySelector<HTMLElement>('[role="listbox"]')
            positioner = element?.parentElement
        }
        if (!element || !positioner) return

        if (element !== observedElement) {
            observer?.disconnect()
            stopViewportObservation?.()
            observedElement = element
            stopViewportObservation = observeViewportResize(element, handleViewportResize)
            const Observer = getMutationObserverCtor()
            observer = Observer ? new Observer(syncPositionerLayer) : null
            let ancestor: Element | null = element
            while (ancestor) {
                observer?.observe(ancestor, { attributes: true, attributeFilter: ['class', 'style'] })
                ancestor = ancestor.parentElement
            }
        }

        placement?.measure(element, positioner)
        const zIndex = getComputedStyle(element)?.zIndex
        if (zIndex && positioner.style.zIndex !== zIndex) positioner.style.zIndex = zIndex
    }

    function handleViewportResize() {
        placement?.reset()
        syncPositionerLayer()
    }

    // 定位容器是浮层的实际堆叠上下文；内容层级变化时须同步容器。
    watchPostEffect(syncPositionerLayer)
    if (open) watch(open, syncPositionerLayer, { flush: 'post' })
    onMounted(() => {
        // 关闭的 Portal 尚无内容元素，视口监听需先于内容挂载建立。
        const documentElement = getDocument()?.documentElement
        if (!stopViewportObservation && documentElement) {
            stopViewportObservation = observeViewportResize(documentElement, handleViewportResize)
        }
        syncPositionerLayer()
    })
    onUpdated(syncPositionerLayer)
    onBeforeUnmount(() => {
        if (modalLayer && currentElement.value) releaseModalSurface(currentElement.value, modalLayer.activeLayer)
        elementObserver?.disconnect()
        observer?.disconnect()
        stopViewportObservation?.()
    })

    usePortalThemeInheritance(toRef(() => anchor(currentElement.value)), currentElement)

    return { style, ref: forwardRef, side: placement?.side, element: computed(() => currentElement.value) }
}
