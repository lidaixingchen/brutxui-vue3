import { getMutationObserverCtor } from './env'

const inertLeases = new WeakMap<Element, { count: number; wasInert: boolean }>()

function acquireInert(element: Element): () => void {
    let lease = inertLeases.get(element)
    if (!lease) {
        lease = { count: 0, wasInert: element.hasAttribute('inert') }
        inertLeases.set(element, lease)
        if (!lease.wasInert) element.setAttribute('inert', '')
    }
    lease.count += 1

    return () => {
        lease.count -= 1
        if (lease.count > 0) return
        inertLeases.delete(element)
        if (!lease.wasInert) element.removeAttribute('inert')
    }
}

function contains(roots: readonly HTMLElement[], target: Node | null): boolean {
    return roots.some(root => root.contains(target))
}

/** 隔离通往可操作区域的各级兄弟分支，保留区域原本的 DOM 位置。 */
function createIsolation(boundary: HTMLElement) {
    const releases = new Map<Element, () => void>()

    function update(roots: readonly HTMLElement[]) {
        const blocked = new Set<Element>()
        const allowed = roots.filter(root => boundary.contains(root))

        function collect(element: Element) {
            if (allowed.some(root => root === element)) return
            for (const child of element.children) {
                if (allowed.some(root => child.contains(root))) collect(child)
                else blocked.add(child)
            }
        }

        if (allowed.length) collect(boundary)
        for (const [node, release] of releases) {
            if (blocked.has(node)) continue
            release()
            releases.delete(node)
        }
        for (const node of blocked) {
            if (!releases.has(node)) releases.set(node, acquireInert(node))
        }
    }

    return update
}

export function restoreIdleFocus(document: Document, target: HTMLElement | null) {
    if (document.activeElement === document.body && target?.isConnected) {
        target.focus({ preventScroll: true })
    }
}

export function isolateLocalInteraction(
    host: HTMLElement,
    mask: HTMLElement,
    options: { interactiveMask?: boolean } = {},
): () => void {
    const document = host.ownerDocument
    const focused = document.activeElement
    const previousFocus = focused instanceof HTMLElement && host.contains(focused) ? focused : null
    const update = createIsolation(host)
    const Observer = getMutationObserverCtor()
    const observer = Observer ? new Observer(() => update([mask])) : undefined

    // 指令宿主本身也可能是按钮或具有 tabindex，内部遮罩仍须保持点击命中。
    const tabIndex = host.getAttribute('tabindex')
    const canTabToHost = host.tabIndex >= 0
    if (canTabToHost) host.tabIndex = -1
    function blockHostEvent(event: Event) {
        if (options.interactiveMask && event.target instanceof Node && mask.contains(event.target)) return
        event.preventDefault()
        event.stopImmediatePropagation()
    }
    function blurHost(event: FocusEvent) {
        if (event.target === host) host.blur()
    }

    const blockedEvents = ['pointerdown', 'pointerup', 'click', 'keydown', 'keyup'] as const
    for (const event of blockedEvents) host.addEventListener(event, blockHostEvent, true)
    host.addEventListener('focusin', blurHost, true)
    update([mask])
    previousFocus?.blur()
    observer?.observe(host, { childList: true })

    return () => {
        observer?.disconnect()
        update([])
        for (const event of blockedEvents) host.removeEventListener(event, blockHostEvent, true)
        host.removeEventListener('focusin', blurHost, true)
        if (canTabToHost && host.getAttribute('tabindex') === '-1') {
            if (tabIndex === null) host.removeAttribute('tabindex')
            else host.setAttribute('tabindex', tabIndex)
        }
        restoreIdleFocus(document, previousFocus)
    }
}

const expandedControl = '[aria-expanded="true"][aria-controls]'
const overlaySurface = '[data-dialog-surface], [data-dismissable-layer], [role="menu"], [role="listbox"]'
const floatingPositioner = '[data-reka-popper-content-wrapper]'

const linkedDialogs = new WeakMap<Document, Map<HTMLElement, HTMLElement>>()

export function linkDialogInteraction(panel: HTMLElement, anchor: HTMLElement): () => void {
    const document = panel.ownerDocument
    let links = linkedDialogs.get(document)
    if (!links) {
        links = new Map()
        linkedDialogs.set(document, links)
    }
    links.set(panel, anchor)
    documentScopes.get(document)?.update()

    return () => {
        const state = documentScopes.get(document)
        const owner = state?.scopes.at(-1)
        const focused = document.activeElement
        const restore = owner?.onRelatedSurfaces && contains(owner.interactiveRoots, panel)
            && (focused === document.body || panel.contains(focused))
        links.delete(panel)
        state?.update()
        if (restore) {
            queueMicrotask(() => {
                if (state?.scopes.at(-1) === owner && allowsDocumentInteraction(anchor)) restoreIdleFocus(document, anchor)
            })
        }
    }
}

function findRelatedSurfaces(document: Document, roots: readonly HTMLElement[]) {
    const related = new Set<HTMLElement>()

    function visit(surface: HTMLElement) {
        if (surface.getAttribute('data-state') === 'closed') return
        const positioner = surface.closest<HTMLElement>(floatingPositioner) ?? surface
        if (contains(roots, positioner) || related.has(positioner)) return
        related.add(positioner)

        // Dialog 遮罩与实际持有焦点的原语属于同一个 Portal 分支。
        if (surface.hasAttribute('data-dialog-surface')) {
            const backdrop = surface.closest('[data-dismissable-layer]')?.previousElementSibling
            if (backdrop instanceof HTMLElement && backdrop.matches('[data-dialog-backdrop][data-state="open"]')) {
                related.add(backdrop)
            }
        }
        followControls(positioner)
    }

    function followControls(root: HTMLElement) {
        const controls = [...root.querySelectorAll<HTMLElement>(expandedControl)]
        if (root.matches(expandedControl)) controls.push(root)
        for (const control of controls) {
            for (const id of control.getAttribute('aria-controls')?.trim().split(/\s+/) ?? []) {
                const surface = document.getElementById(id)
                if (surface?.matches(overlaySurface)) visit(surface)
            }
        }
        for (const [panel, anchor] of linkedDialogs.get(document) ?? []) {
            if (root.contains(anchor)) visit(panel)
        }
    }

    for (const root of roots) followControls(root)
    return [...related]
}

interface DocumentIsolationOptions {
    opener?: HTMLElement | null
    onRelatedSurfaces?: (surfaces: readonly HTMLElement[]) => void
}

interface DocumentScope {
    root: HTMLElement
    roots: readonly HTMLElement[]
    interactiveRoots: readonly HTMLElement[]
    onRelatedSurfaces?: DocumentIsolationOptions['onRelatedSurfaces']
    priority: number
    opener: HTMLElement | null
}

const documentScopes = new WeakMap<Document, {
    scopes: DocumentScope[]
    update: () => void
    dispose: () => void
}>()

export function hasDocumentInteractionScope(document: Document): boolean {
    return documentScopes.has(document)
}

export function allowsDocumentInteraction(element: HTMLElement): boolean {
    const scope = documentScopes.get(element.ownerDocument)?.scopes.at(-1)
    return !scope || contains(scope.interactiveRoots, element)
}

export function isolateDocumentInteraction(root: HTMLElement, priority: number, options: DocumentIsolationOptions = {}) {
    const document = root.ownerDocument
    const body = document.body
    let state = documentScopes.get(document)
    if (!state) {
        const scopes: DocumentScope[] = []
        const updateInert = createIsolation(body)
        const top = () => scopes.at(-1)
        const update = () => {
            const current = top()
            if (!current) {
                updateInert([])
                return
            }
            const related = current.onRelatedSurfaces ? findRelatedSurfaces(document, current.roots) : []
            current.interactiveRoots = [...current.roots, ...related]
            updateInert(current.interactiveRoots)
            current.onRelatedSurfaces?.(related)
            const focused = document.activeElement
            if (focused instanceof HTMLElement && focused !== body && !contains(current.interactiveRoots, focused)) {
                focused.blur()
            }
        }

        function guard(event: Event) {
            const current = top()
            if (!current || !(event.target instanceof Node) || contains(current.interactiveRoots, event.target)) return
            if (event.type === 'focusin') {
                if (event.target instanceof HTMLElement) event.target.blur()
            } else {
                event.preventDefault()
                event.stopImmediatePropagation()
            }
        }

        const Observer = getMutationObserverCtor()
        const observer = Observer ? new Observer(update) : undefined
        observer?.observe(body, {
            childList: true,
            subtree: true,
            attributeFilter: ['id', 'aria-controls', 'aria-expanded', 'data-state'],
        })
        const guardedEvents = ['focusin', 'pointerdown', 'click'] as const
        for (const event of guardedEvents) document.addEventListener(event, guard, true)
        state = {
            scopes,
            update,
            dispose: () => {
                observer?.disconnect()
                for (const event of guardedEvents) document.removeEventListener(event, guard, true)
                documentScopes.delete(document)
            },
        }
        documentScopes.set(document, state)
    }

    const { scopes, update, dispose } = state
    const previous = scopes.at(-1)
    const focused = document.activeElement
    const scope: DocumentScope = {
        root,
        roots: [root],
        interactiveRoots: [root],
        onRelatedSurfaces: options.onRelatedSurfaces,
        priority,
        opener: options.opener !== undefined ? options.opener
            : focused instanceof HTMLElement && focused !== body ? focused : previous?.opener ?? null,
    }
    const index = scopes.findIndex(entry =>
        entry.priority > priority
        || (entry.priority === priority
            && (root.compareDocumentPosition(entry.root) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
    )
    if (index === -1) {
        scopes.push(scope)
    } else {
        scope.opener = previous?.opener ?? null
        scopes.splice(index, 0, scope)
    }
    update()

    return {
        ownsInteraction: () => scopes.at(-1) === scope,
        allow: (roots: readonly HTMLElement[]) => {
            scope.roots = [root, ...roots]
            update()
        },
        release: (restoreFocus = true) => {
            const index = scopes.indexOf(scope)
            if (index < 0) return
            const wasTop = index === scopes.length - 1
            const focused = document.activeElement
            const restore = restoreFocus && wasTop && (focused === body || contains(scope.roots, focused))
            scopes.splice(index, 1)
            for (const other of scopes) {
                if (scope.root.contains(other.opener)) other.opener = scope.opener
            }
            update()
            if (!scopes.length) dispose()
            if (restore) {
                if (focused instanceof HTMLElement && contains(scope.roots, focused)) focused.blur()
                const next = scopes.at(-1)
                restoreIdleFocus(document, scope.opener)
                if (next) restoreIdleFocus(document, next.root)
            }
        },
    }
}
