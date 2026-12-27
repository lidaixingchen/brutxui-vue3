import { describe, expect, it, onTestFinished } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { mount } from '@/test/browser-mount'
import Kbd from './Kbd.vue'
import '../../../dist/styles.css'

const label = 'AudioVolumeToggleMicrophone'
const narrowWidth = '9rem'

describe('Kbd 按键布局', () => {
    it.each(['sm', 'md', 'lg'] as const)('长按键名在 %s 尺寸中按可用宽度换行', size => {
        const view = mount({
            render: () => h('div', { style: { width: narrowWidth } }, [
                h(Kbd, { size }, () => label),
            ]),
        })
        onTestFinished(view.unmount)
        const key = view.element.querySelector('kbd')!
        expect(view.element.scrollWidth).toBe(view.element.clientWidth)
        expect(key.scrollWidth).toBe(key.clientWidth)
        expect(key.textContent).toBe(label)
        const text = document.createRange()
        text.selectNodeContents(key)
        expect(text.getClientRects().length).toBeGreaterThan(1)
    })

    it.each(['default', 'primary', 'secondary', 'accent', 'backlit'] as const)(
        '%s 按住时内阴影可见且保持键帽与正文位置',
        async variant => {
            const view = mount({
                render: () => h('div', [
                    h('p', ['按 ', h(Kbd, { variant }, () => 'Enter'), ' 继续']),
                    h('p', '下一步'),
                ]),
            })
            onTestFinished(view.unmount)
            const key = view.element.querySelector('kbd')!
            const next = view.element.lastElementChild!
            const bounds = () => {
                const box = key.getBoundingClientRect()
                return [box.x, box.y, box.width, box.height, next.getBoundingClientRect().top]
            }
            const resting = bounds()
            const shadow = getComputedStyle(key).boxShadow
            expect(key.tabIndex).toBe(-1)
            await userEvent.hover(key)
            await commands.pressPrimaryPointer()
            try {
                expect(key.matches(':active')).toBe(true)
                await Promise.all(key.getAnimations().map(animation => animation.finished))
                expect(bounds()).toEqual(resting)
                expect(getComputedStyle(key).boxShadow).toContain('inset')
            } finally {
                await commands.releasePrimaryPointer()
            }
            await expect.poll(() => getComputedStyle(key).boxShadow).toBe(shadow)
            expect(bounds()).toEqual(resting)
        },
    )
})
