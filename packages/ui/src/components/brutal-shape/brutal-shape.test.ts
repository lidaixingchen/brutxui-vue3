import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import BrutalShape from './BrutalShape.vue'

describe('BrutalShape', () => {
    it('渲染已知图腾并透传尺寸与 viewBox 坐标系', () => {
        const wrapper = mount(BrutalShape, { props: { name: 'star-8', size: 48 } })
        const svg = wrapper.find('svg')
        expect(svg.exists()).toBe(true)
        expect(svg.attributes('width')).toBe('48')
        expect(svg.attributes('height')).toBe('48')
        expect(svg.attributes('viewBox')).toBe('0 0 100 100')
        expect(svg.html()).toContain('<polygon')
    })

    it('默认填充与描边引用语义令牌以联动主题预设', () => {
        const wrapper = mount(BrutalShape, { props: { name: 'star-4' } })
        const svg = wrapper.find('svg')
        expect(svg.attributes('fill')).toBe('var(--brutal-accent, #FFE66D)')
        expect(svg.attributes('stroke')).toBe('var(--brutal-fg, #000000)')
    })

    it('自定义颜色与描边宽度透传至根元素', () => {
        const wrapper = mount(BrutalShape, {
            props: { name: 'heart', color: 'var(--brutal-destructive)', stroke: 'var(--brutal-bg)', strokeWidth: 6 },
        })
        const svg = wrapper.find('svg')
        expect(svg.attributes('fill')).toBe('var(--brutal-destructive)')
        expect(svg.attributes('stroke')).toBe('var(--brutal-bg)')
        expect(svg.attributes('stroke-width')).toBe('6')
    })

    it('默认对读屏隐藏（纯装饰契约）', () => {
        const wrapper = mount(BrutalShape, { props: { name: 'star-8' } })
        expect(wrapper.find('svg').attributes('aria-hidden')).toBe('true')
    })

    it('语义图形公开图像角色和调用方提供的名称', () => {
        const wrapper = mount(BrutalShape, {
            props: { name: 'heart', decorative: false, 'aria-label': '已收藏' },
        })
        expect(wrapper.attributes('role')).toBe('img')
        expect(wrapper.attributes('aria-label')).toBe('已收藏')
        expect(wrapper.attributes('aria-hidden')).toBeUndefined()
    })

    it('描边超出原有余量时扩充视窗，并保持图案中心', async () => {
        const wrapper = mount(BrutalShape, { props: { name: 'star-8', strokeWidth: 6 } })
        expect(wrapper.attributes('viewBox')).toBe('-1 -1 102 102')
        await wrapper.setProps({ strokeWidth: '12px' })
        expect(wrapper.attributes('viewBox')).toBe('-4 -4 108 108')
        await wrapper.setProps({ strokeWidth: '20%' })
        expect(wrapper.attributes('viewBox')).toBe('-10 -10 120 120')
        await wrapper.setProps({ strokeWidth: 'var(--line)' })
        expect(wrapper.attributes('viewBox')).toBe('0 0 100 100')
        expect(wrapper.attributes('stroke-width')).toBe('var(--line)')
    })

    it('像素心形居中且所有边平行于坐标轴', () => {
        const wrapper = mount(BrutalShape, { props: { name: 'pixel-heart' } })
        const vertices = wrapper.get('polygon').attributes('points')!.split(' ').map(pair => pair.split(',').map(Number))
        for (const [i, [x, y]] of vertices.entries()) {
            const [nextX, nextY] = vertices[(i + 1) % vertices.length]
            expect(x === nextX || y === nextY).toBe(true)
            expect(vertices).toContainEqual([100 - x, y])
        }
        const ys = vertices.map(([, y]) => y)
        expect(Math.min(...ys) + Math.max(...ys)).toBe(100)
    })

    it('未知图腾不渲染并输出告警', () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const wrapper = mount(BrutalShape, { props: { name: 'nonexistent' } })
        expect(wrapper.find('svg').exists()).toBe(false)
        expect(warnSpy).toHaveBeenCalled()
        warnSpy.mockRestore()
    })

    it('支持自定义 class 合并', () => {
        const wrapper = mount(BrutalShape, { props: { name: 'star-8', class: 'custom-class' } })
        expect(wrapper.classes()).toContain('custom-class')
    })
})
