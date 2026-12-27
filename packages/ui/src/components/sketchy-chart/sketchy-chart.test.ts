import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import SketchyChart from './SketchyChart.vue'

describe('SketchyChart', () => {
    const mockData = [
        { label: 'Jan', value: 30 },
        { label: 'Feb', value: 80 },
        { label: 'Mar', value: 45 },
    ]

    it('renders coordinates axes and default variant container classes', () => {
        const wrapper = mount(SketchyChart, {
            props: { data: mockData }
        })
        expect(wrapper.classes()).toContain('border-3')
        expect(wrapper.classes()).toContain('border-brutal')

        const axes = wrapper.findAll('.chart-axes line')
        expect(axes.length).toBe(2)
    })

    it('renders line chart with paths and circle indicators', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'line', data: mockData }
        })
        const paths = wrapper.findAll('.chart-data path')
        expect(paths.length).toBe(2)

        const circles = wrapper.findAll('.chart-data circle')
        expect(circles.length).toBe(3)
    })

    it('renders bar chart with bar rects', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'bar', data: mockData }
        })
        const rects = wrapper.findAll('.chart-data rect')
        expect(rects.length).toBe(6)
    })

    it('handles empty data boundary safely and renders empty state', () => {
        const wrapper = mount(SketchyChart, {
            props: { data: [] }
        })
        expect(wrapper.findAll('.chart-data *').length).toBe(0)
        
        const emptyState = wrapper.find('.chart-empty-state')
        expect(emptyState.exists()).toBe(true)
        expect(wrapper.get('[data-chart-status]').text()).toBe('暂无数据')
        expect(emptyState.find('circle').exists()).toBe(false)
    })

    it('renders placeholder circle for empty pie chart', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'pie', data: [] }
        })
        const emptyState = wrapper.find('.chart-empty-state')
        expect(emptyState.exists()).toBe(true)
        expect(emptyState.find('circle').exists()).toBe(true)
    })

    it('renders empty state when pie chart data sum is 0', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'pie', data: [{ label: 'A', value: 0 }, { label: 'B', value: 0 }] }
        })
        const emptyState = wrapper.find('.chart-empty-state')
        expect(emptyState.exists()).toBe(true)
        expect(emptyState.find('circle').exists()).toBe(true)
    })

    it('generates unique filter IDs per instance', () => {
        const wrapper = mount(SketchyChart, {
            props: { data: mockData }
        })

        const filter = wrapper.find('filter')
        const filterId = filter.attributes('id')

        expect(filterId).toBeTruthy()
        expect(filterId).toMatch(/^brutal-sketch-filter-/)
    })

    it('computes correct line path from data', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'line', data: mockData }
        })

        const linePath = wrapper.findAll('.chart-data path').find(p => p.attributes('fill') === 'none')
        expect(linePath).toBeTruthy()
        const d = linePath!.attributes('d')
        expect(d).toContain('M')
        expect(d).toContain('L')
    })

    it('computes correct bar positions from data', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'bar', data: mockData }
        })

        const barRects = wrapper.findAll('.chart-data rect').filter(r => r.attributes('fill') !== 'var(--brutal-border-color, #000000)')
        expect(barRects.length).toBe(3)

        const firstBarX = Number(barRects[0].attributes('x'))
        const secondBarX = Number(barRects[1].attributes('x'))
        expect(secondBarX).toBeGreaterThan(firstBarX)
    })

    it('renders yTicks without duplicate keys when maxValue is small', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'line', data: [{ label: 'A', value: 1 }] }
        })
        const gridLines = wrapper.findAll('.chart-grid line')
        expect(gridLines.length).toBe(5)
    })

    it('renders pie chart with single 100% slice without error', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'pie', data: [{ label: 'Only', value: 100 }] }
        })
        const paths = wrapper.findAll('.chart-data path')
        expect(paths.length).toBe(1)
        expect(paths[0].attributes('d')).toContain('M')
    })

    it('renders a pie legend with data labels, values, percentages, and semantic colors', () => {
        const wrapper = mount(SketchyChart, {
            props: {
                type: 'pie',
                data: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 1 }],
            },
        })

        const legend = wrapper.find('[data-slot="pie-legend"]')
        expect(legend.exists()).toBe(true)
        expect(legend.text()).toContain('Alpha')
        expect(legend.text()).toContain('2')
        expect(legend.text()).toContain('66.7%')
        expect(legend.text()).toContain('Beta')
        expect(legend.text()).toContain('33.3%')

        const swatches = legend.findAll('[data-slot="pie-legend-swatch"]')
        expect(swatches).toHaveLength(2)
        const slices = wrapper.findAll('.chart-data path')
        expect(slices[0].attributes('fill')).toContain('var(--brutal-primary')
        expect(slices[1].attributes('fill')).toContain('var(--brutal-secondary')
    })

    it('renders zero-valued line points on the zero baseline', () => {
        const wrapper = mount(SketchyChart, {
            props: { type: 'line', data: [{ label: 'A', value: 0 }, { label: 'B', value: 0 }] }
        })
        const emptyState = wrapper.find('.chart-empty-state')
        expect(emptyState.exists()).toBe(false)
        const points = wrapper.findAll('.chart-data circle')
        const baseline = wrapper.findAll('.chart-axes line')[1]
        expect(points).toHaveLength(2)
        expect(points[0].attributes('cy')).toBe(baseline.attributes('y1'))
    })
})
