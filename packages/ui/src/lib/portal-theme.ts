import { injectDialogRootContext } from 'reka-ui'
import { onBeforeUnmount, toRef, useTemplateRef, watchPostEffect, type Ref } from 'vue'
import { getComputedStyle, getMutationObserverCtor } from './env'
import { THEME_MODE_ATTRIBUTE } from './theme-names'

type ThemeAnchorRef = Readonly<Ref<HTMLElement | null | undefined>>
type PortalElementRef = Readonly<Ref<HTMLElement | null>>

interface InlinePropertyValue {
    value: string
    priority: string
}

function readThemeMode(anchor: HTMLElement): 'light' | 'dark' {
    const scope = anchor.closest(`[${THEME_MODE_ATTRIBUTE}], .dark`)
    const explicitMode = scope?.getAttribute(THEME_MODE_ATTRIBUTE)
    if (explicitMode === 'light' || explicitMode === 'dark') return explicitMode
    return scope?.classList.contains('dark') ? 'dark' : 'light'
}

function readThemeClasses(anchor: HTMLElement, mode: 'light' | 'dark'): Set<string> {
    const classes = new Set<string>()

    if (mode === 'dark') classes.add('dark')

    let current: Element | null = anchor
    while (current) {
        const presetClasses = Array.from(current.classList).filter(className => className.startsWith('theme-'))
        if (presetClasses.length > 0) {
            presetClasses.forEach(className => classes.add(className))
            break
        }
        current = current.parentElement
    }

    return classes
}

function readThemeVariables(computed: CSSStyleDeclaration | undefined): Map<string, string> {
    const variables = new Map<string, string>()
    if (!computed) return variables

    for (let index = 0; index < computed.length; index += 1) {
        const property = computed.item(index)
        if (!property.startsWith('--brutal-')) continue

        const value = computed.getPropertyValue(property).trim()
        if (value) variables.set(property, value)
    }

    return variables
}

function resolveThemeHost(content: HTMLElement): HTMLElement {
    const popperWrapper = content.closest<HTMLElement>('[data-reka-popper-content-wrapper]')
    if (popperWrapper) return popperWrapper

    return content.parentElement && content.parentElement !== content.ownerDocument.body
        ? content.parentElement
        : content
}

function readAncestorPath(anchor: HTMLElement): Element[] {
    const path: Element[] = []
    let current: Element | null = anchor
    while (current) {
        path.push(current)
        current = current.parentElement
    }
    return path
}

function samePath(left: Element[], right: Element[]): boolean {
    return left.length === right.length && left.every((element, index) => element === right[index])
}

/** 让传送到 body 的弹层继承实际触发器所在的主题和排版方向。 */
export function usePortalThemeInheritance(
    anchorRef: ThemeAnchorRef,
    contentRef: PortalElementRef,
    resolveHost = resolveThemeHost,
): void {
    let host: HTMLElement | null = null
    let observer: MutationObserver | null = null
    let observedPath: Element[] = []
    let originalMode: string | null = null
    let inheritedDirection: string | null = null
    let appliedClasses = new Set<string>()
    let originalClasses = new Map<string, boolean>()
    let appliedVariables = new Set<string>()
    let originalVariables = new Map<string, InlinePropertyValue>()

    const restoreHost = (): void => {
        if (!host) return

        if (originalMode === null) host.removeAttribute(THEME_MODE_ATTRIBUTE)
        else host.setAttribute(THEME_MODE_ATTRIBUTE, originalMode)

        if (inheritedDirection && host.getAttribute('dir') === inheritedDirection) host.removeAttribute('dir')
        inheritedDirection = null

        for (const className of appliedClasses) {
            if (!originalClasses.get(className)) host.classList.remove(className)
        }
        for (const [property, previous] of originalVariables) {
            if (previous.value) host.style.setProperty(property, previous.value, previous.priority)
            else host.style.removeProperty(property)
        }

        appliedClasses = new Set()
        originalClasses = new Map()
        appliedVariables = new Set()
        originalVariables = new Map()
        host = null
    }

    const applyTheme = (nextHost: HTMLElement, mode: 'light' | 'dark', classes: Set<string>, variables: Map<string, string>): void => {
        if (host !== nextHost) {
            restoreHost()
            host = nextHost
            originalMode = host.getAttribute(THEME_MODE_ATTRIBUTE)
        }

        if (host.getAttribute(THEME_MODE_ATTRIBUTE) !== mode) host.setAttribute(THEME_MODE_ATTRIBUTE, mode)

        for (const className of appliedClasses) {
            if (classes.has(className)) continue
            if (!originalClasses.get(className)) host.classList.remove(className)
            originalClasses.delete(className)
        }
        for (const className of classes) {
            if (appliedClasses.has(className)) continue
            originalClasses.set(className, host.classList.contains(className))
            host.classList.add(className)
        }
        appliedClasses = classes

        for (const property of appliedVariables) {
            if (variables.has(property)) continue
            const previous = originalVariables.get(property)!
            if (previous.value) host.style.setProperty(property, previous.value, previous.priority)
            else host.style.removeProperty(property)
            originalVariables.delete(property)
        }
        for (const [property, value] of variables) {
            if (!originalVariables.has(property)) {
                originalVariables.set(property, {
                    value: host.style.getPropertyValue(property),
                    priority: host.style.getPropertyPriority(property),
                })
            }
            host.style.setProperty(property, value)
        }
        appliedVariables = new Set(variables.keys())
    }

    const observeAnchor = (anchor: HTMLElement | null | undefined): void => {
        const nextPath = anchor ? readAncestorPath(anchor) : []
        if (samePath(observedPath, nextPath)) return

        observer?.disconnect()
        observer = null
        observedPath = nextPath

        const Observer = getMutationObserverCtor()
        if (nextPath.length > 0 && Observer) {
            observer = new Observer((records) => {
                const currentAnchor = anchorRef.value
                if (!currentAnchor
                    || records.some(record => record.type === 'attributes')
                    || !samePath(observedPath, readAncestorPath(currentAnchor))) {
                    sync()
                }
            })
            for (const element of nextPath) {
                observer.observe(element, {
                    attributes: true,
                    attributeFilter: ['class', 'style', 'dir', THEME_MODE_ATTRIBUTE],
                    childList: true,
                })
            }
        }
    }

    const sync = (): void => {
        const anchor = anchorRef.value
        const content = contentRef.value
        observeAnchor(anchor)

        if (!anchor?.isConnected || !content?.isConnected) {
            restoreHost()
            return
        }

        const mode = readThemeMode(anchor)
        const computed = getComputedStyle(anchor)
        const nextHost = resolveHost(content)
        applyTheme(nextHost, mode, readThemeClasses(anchor, mode), readThemeVariables(computed))

        // 只接管继承的方向，保留宿主和内容自身明确指定的 dir。
        const direction = computed?.direction
        const current = nextHost.getAttribute('dir')
        if (direction && (current === null || current === inheritedDirection)) {
            if (current !== direction) nextHost.setAttribute('dir', direction)
            inheritedDirection = direction
        }
    }

    watchPostEffect(sync)
    onBeforeUnmount(() => {
        observer?.disconnect()
        observer = null
        observedPath = []
        restoreHost()
    })
}

export function useDialogPortalTheme(): void {
    const dialog = injectDialogRootContext(null)
    const portal = useTemplateRef<{ $el: Node }>('themePortal')
    const host = useTemplateRef<HTMLElement>('themeHost')
    if (!dialog) return

    // 受控弹层可以直接打开。传送占位节点留在声明位置，可读取该位置的局部主题。
    const anchor = toRef(() => dialog.triggerElement.value ?? portal.value?.$el?.parentElement)
    usePortalThemeInheritance(anchor, host, element => element)
}
