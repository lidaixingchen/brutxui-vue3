import { describe, expect, it } from 'vitest'
import { watermarkTileSize, wrapWatermarkLine } from './watermark-layout'

describe('水印平铺布局', () => {
    it('直角旋转后横竖尺寸互换，间距仍沿水平和竖直方向叠加', () => {
        for (const angle of [90, -90, 270]) {
            expect(watermarkTileSize([120, 38], angle, [6, 8])).toEqual([44, 128])
        }
        expect(watermarkTileSize([120, 38], 180, [6, 8])).toEqual([126, 46])
    })

    it('斜向图案保留完整投影，文字遵循最小标记尺寸', () => {
        expect(watermarkTileSize([120, 38], 45, [0, 0])).toEqual([112, 112])
        expect(watermarkTileSize([20, 18], -22, [2, 4], [120, 64])).toEqual([122, 68])
    })

    it('长词换行保留家庭表情、组合音标和旗帜', () => {
        const tokens = ['👨‍👩‍👧‍👧', 'e\u0301', '🇨🇳']
        expect(wrapWatermarkLine(tokens.join(''), 1, text => text.length)).toEqual(tokens)
        expect(wrapWatermarkLine('Print  edition', 8, text => text.length)).toEqual(['Print', 'edition'])
    })
})
