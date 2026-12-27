import { getComputedStyle } from '@/lib/env'

const DEGREES_PER_HALF_TURN = 180

export interface CardFrame {
    width: number
    height: number
    leftSpace: number
    shadowSpace: number
}

/** 只在进入卡片时沿外层布局查找限制投影的滚动区。 */
export function cardClippingParents(frame: HTMLElement) {
    const parents: HTMLElement[] = []
    for (let node = frame.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node)?.overflowX
        if (overflow && overflow !== 'visible') parents.push(node)
    }
    return parents
}

export function measureCardFrame(frame: HTMLElement, rect: DOMRect, parents: HTMLElement[]): CardFrame {
    let left = 0
    let right = frame.ownerDocument.documentElement.clientWidth
    for (const parent of parents) {
        const start = parent.getBoundingClientRect().left + parent.clientLeft
        left = Math.max(left, start)
        right = Math.min(right, start + parent.clientWidth)
    }
    return {
        width: rect.width,
        height: rect.height,
        leftSpace: Math.max(0, rect.left - left),
        shadowSpace: Math.max(0, right - (frame.parentElement?.getBoundingClientRect().right ?? rect.right)),
    }
}

function tiltDepth(span: number, angle: number) {
    return span / 2 * Math.abs(Math.sin(angle * Math.PI / DEGREES_PER_HALF_TURN))
}

/**
 * 透视除法会放大靠近观察者的一侧。用两轴偏转产生的最大深度限制缩放，
 * 使卡片半宽在离观察者最近处也能落进视口和所有外层滚动区。
 */
export function fitCardScale(frame: CardFrame, rx: number, ry: number, perspective: number, scale: number, shadowShift: number) {
    const halfWidth = frame.width / 2
    const leftRoom = frame.leftSpace - Math.max(0, shadowShift)
    const rightRoom = frame.shadowSpace + Math.min(0, shadowShift)
    const room = halfWidth + Math.max(0, Math.min(leftRoom, rightRoom))
    const depth = tiltDepth(frame.width, ry) + tiltDepth(frame.height, rx)
    const ceiling = 1 / (halfWidth / room + depth / perspective)
    return Math.min(scale, ceiling)
}
