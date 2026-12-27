import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import NoiseBackground from './NoiseBackground.vue'

let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
    if (wrapper) {
        wrapper.unmount()
        wrapper = null
    }
})

describe('NoiseBackground', () => {
    it('renders with default props', () => {
        wrapper = mount(NoiseBackground)
        expect(wrapper.exists()).toBe(true)
    })

    it('renders SVG filter element', () => {
        wrapper = mount(NoiseBackground)
        const svg = wrapper.find('svg')
        expect(svg.exists()).toBe(true)
        const filter = wrapper.find('filter')
        expect(filter.exists()).toBe(true)
    })

    it('renders feTurbulence element', () => {
        wrapper = mount(NoiseBackground)
        const turbulence = wrapper.find('feTurbulence')
        expect(turbulence.exists()).toBe(true)
    })

    it('applies custom class', () => {
        wrapper = mount(NoiseBackground, {
            props: { class: 'custom-noise' },
        })
        expect(wrapper.classes()).toContain('custom-noise')
    })

    it('applies rounded variant', () => {
        wrapper = mount(NoiseBackground, {
            props: { rounded: 'default' },
        })
        expect(wrapper.classes()).toContain('rounded-brutal')
    })

    it('renders slot content', () => {
        wrapper = mount(NoiseBackground, {
            slots: {
                default: '<div class="slot-content">Content</div>',
            },
        })
        const slotContent = wrapper.find('.slot-content')
        expect(slotContent.exists()).toBe(true)
        expect(slotContent.text()).toBe('Content')
    })

    it('sets correct feTurbulence type', () => {
        wrapper = mount(NoiseBackground, {
            props: { type: 'turbulence' },
        })
        const turbulence = wrapper.find('feTurbulence')
        expect(turbulence.attributes('type')).toBe('turbulence')
    })

    it('sets correct baseFrequency', () => {
        wrapper = mount(NoiseBackground, {
            props: { frequency: 0.8 },
        })
        const turbulence = wrapper.find('feTurbulence')
        // Vue 3 会将 camelCase 属性转为 kebab-case，但 SVG 属性保持原样
        const baseFreq = turbulence.attributes('baseFrequency') ?? turbulence.attributes('basefrequency')
        expect(baseFreq).toBe('0.8')
    })

    it('sets correct numOctaves', () => {
        wrapper = mount(NoiseBackground, {
            props: { octaves: 5 },
        })
        const turbulence = wrapper.find('feTurbulence')
        const numOct = turbulence.attributes('numOctaves') ?? turbulence.attributes('numoctaves')
        expect(numOct).toBe('5')
    })

    it('sets correct opacity on rect', () => {
        wrapper = mount(NoiseBackground, {
            props: { opacity: 0.7 },
        })
        const rect = wrapper.find('rect')
        expect(rect.attributes('opacity')).toBe('0.7')
    })

    it('has pointer-events-none on SVG', () => {
        wrapper = mount(NoiseBackground)
        const svg = wrapper.find('svg')
        expect(svg.classes()).toContain('pointer-events-none')
    })

    it('has aria-hidden on SVG', () => {
        wrapper = mount(NoiseBackground)
        const svg = wrapper.find('svg')
        expect(svg.attributes('aria-hidden')).toBe('true')
    })

    it('applies rounded-brutal variant when rounded is lg', () => {
        wrapper = mount(NoiseBackground, {
            props: { rounded: 'lg' },
        })
        expect(wrapper.classes()).toContain('rounded-brutal')
    })

    it('resets baseFrequency back to initial frequency prop when animation stops', async () => {
        wrapper = mount(NoiseBackground, {
            props: {
                frequency: 0.5,
                animated: true,
                animationDuration: 1,
            },
        })

        const turbulence = wrapper.find('feTurbulence')
        await wrapper.setProps({ animated: false })
        expect(turbulence.attributes('baseFrequency') ?? turbulence.attributes('basefrequency')).toBe('0.5')
    })

    it('纹理层单独裁切并在容器内隔离内容层级', () => {
        wrapper = mount(NoiseBackground, {
            slots: {
                default: '<p>Test</p>',
            },
        })
        expect(wrapper.classes()).toContain('isolate')
        expect(wrapper.classes()).not.toContain('overflow-hidden')
        expect(wrapper.get('svg').classes()).toEqual(expect.arrayContaining(['rounded-[inherit]', 'overflow-hidden']))
        expect(wrapper.get('p').element.parentElement?.classList.contains('relative')).toBe(true)
    })

    it('将静态和动态参数归一到 SVG 支持的范围', async () => {
        wrapper = mount(NoiseBackground, {
            props: { frequency: -1, octaves: 2.9, opacity: 1.3 },
        })
        const filter = wrapper.get('feTurbulence')
        const rect = wrapper.get('rect')
        expect(filter.attributes('baseFrequency')).toBe('0')
        expect(filter.attributes('numOctaves')).toBe('2')
        expect(rect.attributes('opacity')).toBe('1')
        await wrapper.setProps({ frequency: Infinity, octaves: NaN, opacity: -1 })
        expect(filter.attributes('baseFrequency')).toBe('0.65')
        expect(filter.attributes('numOctaves')).toBe('3')
        expect(rect.attributes('opacity')).toBe('0')
    })

    it('振幅随基础频率收敛，静止和透明的纹理释放动画帧', async () => {
        const frames = new Map<number, FrameRequestCallback>()
        let handle = 0
        vi.stubGlobal('IntersectionObserver', undefined)
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
            frames.set(handle, callback)
            return handle++
        })
        vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
        const step = (now: number) => {
            const [id, callback] = [...frames][0]
            frames.delete(id)
            callback(now)
        }
        try {
            wrapper = mount(NoiseBackground, {
                props: { animated: true, frequency: 0.02, animationRange: 0.4, animationDuration: 1 },
            })
            await nextTick()
            const filter = wrapper.get('feTurbulence')
            expect(frames.size).toBe(1)
            await wrapper.setProps({ opacity: 0 })
            expect(frames.size).toBe(0)
            await wrapper.setProps({ opacity: 0.5 })
            step(0)
            step(250)
            expect(Number(filter.attributes('baseFrequency'))).toBeCloseTo(0.04)
            step(750)
            expect(Number(filter.attributes('baseFrequency'))).toBeCloseTo(0)
            await wrapper.setProps({ animationRange: 0 })
            expect(frames.size).toBe(0)
            expect(filter.attributes('baseFrequency')).toBe('0.02')
            await wrapper.setProps({ animationRange: 0.1, animationDuration: NaN })
            expect(frames.size).toBe(0)
            await wrapper.setProps({ animationDuration: 1 })
            expect(frames.size).toBe(1)
            wrapper.unmount()
            wrapper = null
            expect(frames.size).toBe(0)
        } finally {
            vi.unstubAllGlobals()
        }
    })
})
