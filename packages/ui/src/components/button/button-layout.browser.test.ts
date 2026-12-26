import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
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
    it.each([
        { size: 'default', width: '7rem' },
        { size: 'lg', width: '8rem' },
        { size: 'xl', width: '8rem' },
    ] as const)('$size 在窄栏优先压缩留白，保持常用单词完整', ({ size, width }) => {
        const fixture = mount({
            render: () => h('div', { style: { width } }, [
                h(Button, { size, flair: 'ticket' }, () => 'Continue'),
                h(Button, { size, flair: 'hazard' }, () => 'Settings'),
            ]),
        })
        try {
            const buttons = fixture.element.querySelectorAll('button')
            expect(buttons).toHaveLength(2)
            for (const button of buttons) {
                const word = document.createRange()
                word.selectNodeContents(button)
                expect(word.getClientRects()).toHaveLength(1)
                expectLabelInside(button)
                expect(button.scrollWidth).toBe(button.clientWidth)
            }
        } finally {
            fixture.unmount()
        }
    })

    it.each(['default', 'icon'] as const)('asChild 的 %s 加载反馈保留链接焦点和单一根节点', async size => {
        const busy = ref(false)
        const fixture = mount({
            render: () => h('div', null, h(Button, {
                asChild: true, size, loading: busy.value, effect: 'glitch',
            }, () => h('a', { href: '#save', 'aria-label': '保存' },
                size === 'icon' ? [h('svg', { 'aria-hidden': true })] : '保存'))),
        })
        try {
            const link = fixture.element.querySelector('a')!
            link.focus()
            busy.value = true
            await nextTick()
            expect(fixture.element.childElementCount).toBe(1)
            expect(document.activeElement).toBe(link)
            expect(link.getAttribute('aria-busy')).toBe('true')
            const indicator = getComputedStyle(link, '::before')
            expect(indicator.display).not.toBe('none')
            expect(indicator.content).not.toBe('none')
            expect(parseFloat(indicator.width)).toBeGreaterThan(0)
            expect(indicator.width).toBe(indicator.height)
            busy.value = false
            await nextTick()
            expect(document.activeElement).toBe(link)
            expect(link.hasAttribute('aria-busy')).toBe(false)
        } finally {
            fixture.unmount()
        }
    })

    it('图标按钮加载时居中显示指示器并保留图标插槽', async () => {
        const busy = ref(false)
        const fixture = mount({
            render: () => h(Button, { size: 'icon', loading: busy.value, 'aria-label': '刷新' },
                () => h('svg', { 'aria-hidden': true, 'data-icon': '' })),
        })
        try {
            const button = fixture.element
            const icon = button.querySelector('[data-icon]')!
            const original = button.getBoundingClientRect()
            busy.value = true
            await nextTick()
            const spinner = button.querySelector('.animate-spin')!.getBoundingClientRect()
            expect(button.getBoundingClientRect().width).toBe(original.width)
            expect(spinner.left + spinner.width / 2).toBeCloseTo(original.left + original.width / 2)
            expect(button.querySelector('[data-icon]')).toBe(icon)
            expect(getComputedStyle(icon).position).toBe('absolute')
            busy.value = false
            await nextTick()
            expect(button.querySelector('[data-icon]')).toBe(icon)
            expect(getComputedStyle(icon).position).toBe('static')
        } finally {
            fixture.unmount()
        }
    })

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
