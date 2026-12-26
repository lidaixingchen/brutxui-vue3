import { describe, expect, it } from 'vitest'
import { calculateTourPopoverPosition, getTourPopoverLimits, POPOVER_GAP_PX, VIEWPORT_MARGIN_PX } from './tour-popover-position'

describe('getTourPopoverLimits', () => {
    const viewport = { width: 640, height: 320 }
    const width = 360
    const minimumHeight = 160
    const target = { left: 300, top: 190, width: 40, height: 40 }
    const clearance = POPOVER_GAP_PX + VIEWPORT_MARGIN_PX

    it('一侧放得下面板时保留完整高度', () => {
        const left = width + clearance
        expect(getTourPopoverLimits({ ...target, left }, viewport, width, minimumHeight)).toEqual({})
    })

    it('上下空间有限时为居中的固定目标留出横向位置', () => {
        const centered = { ...target, top: (viewport.height - target.height) / 2 }
        expect(getTourPopoverLimits(centered, viewport, width, minimumHeight)).toEqual({ maxWidth: centered.left - clearance })
        expect(getTourPopoverLimits({ ...centered, left: 0, width: viewport.width }, viewport, width, minimumHeight)).toEqual({})
    })

    it('优先使用目标上下两侧更大的空间并为小数坐标留出间隔', () => {
        expect(getTourPopoverLimits(target, viewport, width, minimumHeight).maxHeight).toBe(target.top - clearance)
        const nearTop = { ...target, top: 32.5 }
        expect(getTourPopoverLimits(nearTop, viewport, width, minimumHeight).maxHeight)
            .toBe(Math.floor(viewport.height - nearTop.top - target.height - clearance))
    })
})

describe('calculateTourPopoverPosition', () => {
    it('uses the default bottom placement when there is enough room', () => {
        expect(calculateTourPopoverPosition({
            target: { left: 120, top: 100, width: 40, height: 30 },
            popover: { width: 200, height: 100 },
            viewport: { width: 390, height: 844 },
        })).toEqual({ left: 40, top: 142 })
    })

    it('prefers the opposite placement before trying a perpendicular side', () => {
        expect(calculateTourPopoverPosition({
            target: { left: 300, top: 380, width: 60, height: 40 },
            popover: { width: 280, height: 230 },
            viewport: { width: 390, height: 844 },
            placement: 'right',
        })).toEqual({ left: 8, top: 285 })
    })

    it('moves a side placement to an available perpendicular side on a narrow viewport', () => {
        expect(calculateTourPopoverPosition({
            target: { left: 157, top: 402, width: 78, height: 40 },
            popover: { width: 280, height: 230 },
            viewport: { width: 390, height: 844 },
            placement: 'right',
        })).toEqual({ left: 56, top: 160 })
    })

    it('selects the position with the least target overlap when no side fits', () => {
        expect(calculateTourPopoverPosition({
            target: { left: 300, top: 110, width: 20, height: 20 },
            popover: { width: 300, height: 220 },
            viewport: { width: 320, height: 240 },
            placement: 'right',
        })).toEqual({ left: 8, top: 10 })
    })
})
