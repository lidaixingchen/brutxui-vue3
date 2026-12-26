import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Button from './Button.vue'

const textSizes = ['sm', 'default', 'lg', 'xl'] as const
const narrowWidth = '10rem'
const longLabel = 'Save changes and notify everyone'
const token = 'ConfirmPublicationSettings'

function expectLabelInside(button: HTMLElement) {
    const rect = button.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(button)
    for (const line of range.getClientRects()) {
        expect(line.left).toBeGreaterThanOrEqual(rect.left)
        expect(line.top).toBeGreaterThanOrEqual(rect.top)
        expect(line.right).toBeLessThanOrEqual(rect.right)
        expect(line.bottom).toBeLessThanOrEqual(rect.bottom)
    }
}

describe('Button 窄容器排版', () => {
    it.each(textSizes)('%s 在窄栏内显示完整的长标签、链接和加载图标', size => {
        const fixture = mount({
            render: () => h('div', { style: { width: narrowWidth, display: 'grid' } }, [
                h(Button, { size }, () => longLabel),
                h(Button, { size, asChild: true }, () => h('a', { href: '#settings' }, token)),
                h(Button, { size, loading: true }, () => '正在保存并通知'),
            ]),
        })
        try {
            const box = fixture.element.getBoundingClientRect()
            const controls = fixture.element.querySelectorAll<HTMLElement>('button, a')
            expect(controls).toHaveLength(3)
            for (const control of controls) {
                expect(control.getBoundingClientRect().width).toBeLessThanOrEqual(box.width)
                expectLabelInside(control)
            }
            const loader = fixture.element.querySelector('svg')!
            const icon = loader.getBoundingClientRect()
            expect(getComputedStyle(loader.parentElement!).flexWrap).toBe('wrap')
            expect(icon.width).toBeGreaterThan(0)
            expect(icon.width).toBe(icon.height)
        } finally {
            fixture.unmount()
        }
    })
})
