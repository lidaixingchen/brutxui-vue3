import { describe, expect, it, vi } from 'vitest'
import { observePointerPosition } from '@/lib/pointer-position'
import { handleScrollButtonMove } from './select-pointer'

function scrollButton(doc: Document) {
    const button = doc.body.appendChild(doc.createElement('div'))
    const icon = button.appendChild(doc.createElement('span'))
    const scroll = vi.fn()
    button.addEventListener('pointermove', handleScrollButtonMove, true)
    button.addEventListener('pointermove', scroll)
    return (options: PointerEventInit = {}) => {
        scroll.mockClear()
        icon.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', ...options }))
        return scroll.mock.calls.length
    }
}

describe('Select 滚动箭头的指针位置', () => {
    it('同一文档共享监听，卸载最后一个选择器时释放坐标与监听', () => {
        const doc = document.implementation.createHTMLDocument()
        const add = vi.spyOn(doc, 'addEventListener')
        const remove = vi.spyOn(doc, 'removeEventListener')
        const move = scrollButton(doc)
        const first = observePointerPosition(doc)
        const last = observePointerPosition(doc)
        expect(add.mock.calls.filter(([type]) => type === 'pointermove')).toHaveLength(1)
        expect(move()).toBe(1)
        first()
        expect(move()).toBe(0)
        last()
        expect(remove.mock.calls.filter(([type]) => type === 'pointermove')).toHaveLength(1)
        const release = observePointerPosition(doc)
        expect(move()).toBe(1)
        release()
    })

    it('跨文档、移出页面后重新进入、按住鼠标和触摸输入独立处理', () => {
        const doc = document.implementation.createHTMLDocument()
        const other = document.implementation.createHTMLDocument()
        const release = observePointerPosition(doc)
        const releaseOther = observePointerPosition(other)
        const move = scrollButton(doc)
        const moveOther = scrollButton(other)
        expect(move()).toBe(1)
        expect(moveOther()).toBe(1)
        expect(move()).toBe(0)
        expect(move({ pointerType: 'touch' })).toBe(1)
        expect(move({ pointerType: 'pen' })).toBe(1)
        expect(move({ buttons: 1 })).toBe(1)
        doc.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
        expect(move()).toBe(1)
        expect(moveOther()).toBe(0)
        release()
        releaseOther()
    })
})
