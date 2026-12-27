import { afterEach, describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import Watermark from './Watermark.vue'
import Button from '../button/Button.vue'

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function pattern() {
    return mounted!.element.querySelector<HTMLElement>('[style*="background-image"]')
}

describe('水印绘制和操作范围', () => {
    it('旋转宽幅图像后保留完整矩形和间距', async () => {
        const width = 120
        const height = 38
        const gap: [number, number] = [6, 8]
        const source = document.createElement('canvas')
        source.width = width
        source.height = height
        source.getContext('2d')!.fillRect(0, 0, width, height)
        mounted = mount(Watermark, { props: { image: source.toDataURL(), width, height, rotate: 90, gap } })
        await expect.poll(() => pattern()?.style.backgroundSize).toBe(`${height + gap[0]}px ${width + gap[1]}px`)
    })

    it('水印边缘保留按钮的鼠标命中范围', async () => {
        mounted = mount({
            render: () => h(Watermark, { content: 'DRAFT', style: { width: '10rem', height: '5rem' } },
                () => h(Button, { style: { position: 'absolute', right: '-1rem' } }, () => '预览')),
        })
        await nextTick()
        const button = mounted.element.querySelector('button')!
        const host = mounted.element.getBoundingClientRect()
        const box = button.getBoundingClientRect()
        const target = document.elementFromPoint((host.right + box.right) / 2, box.top + box.height / 2)
        expect(target?.closest('button')).toBe(button)
        expect(pattern()?.closest('[aria-hidden="true"]')).toBeTruthy()
    })
})
