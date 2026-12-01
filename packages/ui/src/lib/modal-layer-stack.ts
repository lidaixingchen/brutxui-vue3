import { shallowReactive, type InjectionKey } from 'vue'

export interface ActiveModalLayer {
    readonly parent?: ActiveModalLayer | null
    readOrder: () => number
    readZIndex: () => number | null
    readElement?: () => HTMLElement | null
}

export const imperativeOverlayContextKey: InjectionKey<{
    anchor: HTMLElement | null
    order: number
}> = Symbol('ImperativeOverlayContext')

const documentLayers = new WeakMap<Document, ActiveModalLayer[]>()
const modalSurfaces = new WeakMap<Element, ActiveModalLayer>()
let modalLayerOrder = 0

export function nextModalLayerOrder(): number {
    return ++modalLayerOrder
}

function isDescendant(layer: ActiveModalLayer, ancestor: ActiveModalLayer): boolean {
    for (let parent = layer.parent; parent; parent = parent.parent) {
        if (parent === ancestor) return true
    }
    return false
}

function opensBefore(left: ActiveModalLayer, right: ActiveModalLayer): boolean {
    if (left === right || isDescendant(left, right)) return false
    return isDescendant(right, left) || left.readOrder() < right.readOrder()
}

function getDocumentLayers(document: Document): ActiveModalLayer[] {
    let layers = documentLayers.get(document)
    if (!layers) {
        layers = shallowReactive<ActiveModalLayer[]>([])
        documentLayers.set(document, layers)
    }
    return layers
}

export function addActiveModalLayer(document: Document, layer: ActiveModalLayer): () => void {
    const activeLayers = getDocumentLayers(document)
    const nextIndex = activeLayers.findIndex(activeLayer => opensBefore(layer, activeLayer))
    const afterAncestors = activeLayers.reduce((position, activeLayer, index) =>
        isDescendant(layer, activeLayer) ? index + 1 : position, 0)
    const insertionIndex = Math.max(afterAncestors, nextIndex === -1 ? activeLayers.length : nextIndex)
    activeLayers.splice(insertionIndex, 0, layer)

    return () => {
        const index = activeLayers.indexOf(layer)
        if (index !== -1) activeLayers.splice(index, 1)
    }
}

export function readHighestModalLayer(document: Document, before?: ActiveModalLayer): number | null {
    return getHighestModalLayer(document, before)?.readZIndex() ?? null
}

export function getHighestModalLayer(document: Document, before?: ActiveModalLayer): ActiveModalLayer | undefined {
    const layers = getDocumentLayers(document)
    const registered = before !== undefined && layers.includes(before)
    let highest: ActiveModalLayer | undefined
    let highestValue = -Infinity
    for (const layer of layers) {
        if (layer === before) break
        if (before && !registered && !opensBefore(layer, before)) continue
        const value = layer.readZIndex()
        if (value !== null && value >= highestValue) {
            highest = layer
            highestValue = value
        }
    }
    return highest
}

export function associateModalSurface(element: HTMLElement, layer: ActiveModalLayer): void {
    modalSurfaces.set(element, layer)
}

export function releaseModalSurface(element: HTMLElement, layer: ActiveModalLayer): void {
    if (modalSurfaces.get(element) === layer) modalSurfaces.delete(element)
}

export function belongsToModalLayer(element: Element, layer: ActiveModalLayer): boolean {
    for (let current: Element | null = element; current; current = current.parentElement) {
        const owner = modalSurfaces.get(current)
        if (owner && (owner === layer || isDescendant(owner, layer))) return true
    }
    return false
}
