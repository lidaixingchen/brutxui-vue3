import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Card3D from './Card3D.vue'
import '../../../dist/styles.css'

const PANEL_WIDTH = 440
const SMALL_PANEL_WIDTH = 280
const MAX_ROTATION = 18
const HOVER_SCALE = 1.1
const EDGE_TOLERANCE = 1

it('卡片在滚动面板内偏转和切换阴影时保持宽度与投影轮廓', async () => {
    const width = ref(PANEL_WIDTH)
    const shadow = ref<'lg' | 'xl'>('xl')
    const fixture = mount(defineComponent({
        setup: () => () => h('div', {
            style: { width: `${width.value}px`, overflow: 'auto' },
        }, [
            h(Card3D, {
                scale: HOVER_SCALE,
                shadow: shadow.value,
                maxRotation: MAX_ROTATION,
            }, () => h('p', { class: 'p-4' }, '活动门票')),
        ]),
    }))
    onTestFinished(fixture.unmount)
    const panel = fixture.element
    const frame = panel.querySelector<HTMLElement>('[role="group"]')!
    const face = frame.firstElementChild as HTMLElement
    const projection = frame.lastElementChild as HTMLElement
    const settle = async () => {
        await nextTick()
        await new Promise(requestAnimationFrame)
        await Promise.all(frame.getAnimations({ subtree: true }).map(animation => animation.finished))
    }
    const checkLayout = () => {
        const front = face.getBoundingClientRect()
        const cast = projection.getBoundingClientRect()
        const bounds = panel.getBoundingClientRect()
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth + EDGE_TOLERANCE)
        expect(Math.max(front.right, cast.right)).toBeLessThanOrEqual(bounds.right + EDGE_TOLERANCE)
        expect(Math.min(front.left, cast.left)).toBeGreaterThanOrEqual(bounds.left - EDGE_TOLERANCE)
        expect(front.width).toBeCloseTo(cast.width)
        expect(front.height).toBeCloseTo(cast.height)
    }
    await settle()
    checkLayout()
    shadow.value = 'lg'
    width.value = SMALL_PANEL_WIDTH
    await settle()
    checkLayout()
    const bounds = frame.getBoundingClientRect()
    const move = async () => {
        frame.dispatchEvent(new PointerEvent('pointermove', {
            pointerType: 'mouse', isPrimary: true, clientX: bounds.left, clientY: bounds.top,
        }))
        await settle()
    }
    await move()
    const atCorner = face.style.transform
    expect(atCorner).toContain(`rotateX(${MAX_ROTATION}deg) rotateY(-${MAX_ROTATION}deg)`)
    checkLayout()
    await move()
    expect(face.style.transform).toBe(atCorner)
    checkLayout()
    width.value = PANEL_WIDTH
    await expect.poll(() => face.style.transform).not.toBe(atCorner)
    await settle()
    checkLayout()
    frame.dispatchEvent(new PointerEvent('pointercancel'))
    await settle()
    expect(face.style.transform).toContain('rotateY(0deg) scale(1)')
    checkLayout()
})
