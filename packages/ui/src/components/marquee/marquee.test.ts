import { h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import Marquee from './Marquee.vue'

describe('Marquee', () => {
    it('renders container with base classes', () => {
        const wrapper = mount(Marquee, {
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        expect(container.exists()).toBe(true)
        expect(container.classes()).toContain('relative')
        expect(container.classes()).toContain('grid')
        expect(container.classes()).toContain('overflow-hidden')
        expect(container.classes()).toContain('border-y-3')
        expect(container.classes()).toContain('border-brutal')
        expect(container.classes()).toContain('bg-brutal-bg')
        expect(container.classes()).toContain('text-brutal-fg')
        expect(container.classes()).toContain('font-black')
        expect(container.classes()).toContain('uppercase')
        expect(container.classes()).toContain('select-none')
    })

    it('renders two tracks', () => {
        const wrapper = mount(Marquee, {
            slots: { default: 'Item' },
        })
        const tracks = wrapper.findAll('[class*="animate-marquee"]')
        expect(tracks.length).toBe(2)
    })

    it('second track has aria-hidden attribute', () => {
        const wrapper = mount(Marquee, {
            slots: { default: 'Item' },
        })
        const tracks = wrapper.findAll('[class*="animate-marquee"]')
        expect(tracks[1].attributes('aria-hidden')).toBe('true')
    })

    it('applies left direction class by default', () => {
        const wrapper = mount(Marquee, {
            slots: { default: 'Item' },
        })
        const tracks = wrapper.findAll('[class*="animate-marquee"]')
        expect(tracks[0].classes()).toContain('animate-marquee-left')
    })

    it('applies right direction class', () => {
        const wrapper = mount(Marquee, {
            props: { direction: 'right' },
            slots: { default: 'Item' },
        })
        const tracks = wrapper.findAll('[class*="animate-marquee"]')
        expect(tracks[0].classes()).toContain('animate-marquee-right')
    })

    it('applies fade mask-image style when fade is true', () => {
        const wrapper = mount(Marquee, {
            props: { fade: true },
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        const classList = container.classes().join(' ')
        expect(classList).toContain('mask-image')
    })

    it('does not apply mask-image when fade is false', () => {
        const wrapper = mount(Marquee, {
            props: { fade: false },
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        const classList = container.classes().join(' ')
        expect(classList).not.toContain('mask-image')
    })

    it('applies custom class', () => {
        const wrapper = mount(Marquee, {
            props: { class: 'custom-class' },
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        expect(container.classes()).toContain('custom-class')
    })

    it('sets --speed CSS variable', () => {
        const wrapper = mount(Marquee, {
            props: { speed: 30 },
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        const style = container.attributes('style') ?? ''
        expect(style).toContain('--speed: 30s')
    })

    it('clamps speed to minimum 0.1s when non-positive or invalid', () => {
        const wrapper0 = mount(Marquee, {
            props: { speed: 0 },
            slots: { default: 'Item' },
        })
        expect(wrapper0.find('div').attributes('style')).toContain('--speed: 0.1s')

        const wrapperNeg = mount(Marquee, {
            props: { speed: -5 },
            slots: { default: 'Item' },
        })
        expect(wrapperNeg.find('div').attributes('style')).toContain('--speed: 0.1s')

        const wrapperNaN = mount(Marquee, {
            props: { speed: Number.NaN },
            slots: { default: 'Item' },
        })
        expect(wrapperNaN.find('div').attributes('style')).toContain('--speed: 20s')
    })

    it('悬停暂停规则只关联跑马灯组', () => {
        const wrapper = mount(Marquee, {
            props: { pauseOnHover: true },
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        expect(container.classes()).toContain('group/marquee')
        const tracks = wrapper.findAll('[class*="animate-marquee"]')
        expect(tracks[0].classes()).toContain('group-hover/marquee:[animation-play-state:paused]!')
        expect(tracks[1].classes()).toContain('group-hover/marquee:[animation-play-state:paused]!')
    })

    it.each(['canvas', 'audio', 'video', 'x-print', 'output'])('%s 只挂载在原轨道', async tag => {
        const wrapper = mount(Marquee, {
            slots: { default: () => h(tag, { id: 'original' }) },
        })
        await nextTick()
        expect(wrapper.findAll(tag)).toHaveLength(1)
        expect(wrapper.get('[inert]').element.childNodes).toHaveLength(0)
        expect(wrapper.get('[inert]').classes()).toContain('hidden')
        wrapper.unmount()
    })

    it('动态更新展示文字时副本同步内容，原件保留唯一标识', async () => {
        const label = ref('周六')
        const wrapper = mount(Marquee, {
            slots: { default: () => h('span', { id: 'print-day' }, label.value) },
        })
        expect(wrapper.findAll('#print-day')).toHaveLength(1)
        label.value = '周日'
        await nextTick()
        await Promise.resolve()
        expect(wrapper.get('[inert]').text()).toBe('周日')
        expect(wrapper.findAll('#print-day')).toHaveLength(1)
        wrapper.unmount()
    })

    it('renders slot content in both tracks', () => {
        const wrapper = mount(Marquee, {
            slots: { default: 'MarqueeItem' },
        })
        const [source, clone] = wrapper.findAll('[class*="animate-marquee"]')
        expect(source.text()).toBe('MarqueeItem')
        expect(clone.text()).toBe('MarqueeItem')
    })

    describe('variant', () => {
        it('applies default variant by default', () => {
            const wrapper = mount(Marquee, {
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('bg-brutal-bg')
            expect(container.classes()).toContain('text-brutal-fg')
        })

        it('applies primary variant', () => {
            const wrapper = mount(Marquee, {
                props: { variant: 'primary' },
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('bg-brutal-primary')
            expect(container.classes()).toContain('text-brutal-primary-foreground')
        })

        it('applies muted variant', () => {
            const wrapper = mount(Marquee, {
                props: { variant: 'muted' },
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('bg-brutal-muted')
            expect(container.classes()).toContain('text-brutal-muted-foreground')
        })

        it('applies default variant', () => {
            const wrapper = mount(Marquee, {
                props: { variant: 'default' },
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('bg-brutal-bg')
        })
    })

    describe('size', () => {
        it('applies default size classes by default', () => {
            const wrapper = mount(Marquee, {
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('py-4')
            expect(container.classes()).toContain('text-xl')
            expect(container.classes()).toContain('tracking-widest')
        })

        it('applies sm size classes', () => {
            const wrapper = mount(Marquee, {
                props: { size: 'sm' },
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('py-2')
            expect(container.classes()).toContain('text-sm')
            expect(container.classes()).toContain('tracking-wider')
        })

        it('applies lg size classes', () => {
            const wrapper = mount(Marquee, {
                props: { size: 'lg' },
                slots: { default: 'Item' },
            })
            const container = wrapper.find('div')
            expect(container.classes()).toContain('py-6')
            expect(container.classes()).toContain('text-2xl')
        })
    })
})
