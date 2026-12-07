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
        expect(container.classes()).toContain('flex')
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

    it('applies group class to container and group-hover pause class when pauseOnHover is true', () => {
        const wrapper = mount(Marquee, {
            props: { pauseOnHover: true },
            slots: { default: 'Item' },
        })
        const container = wrapper.find('div')
        expect(container.classes()).toContain('group')
        const tracks = wrapper.findAll('[class*="animate-marquee"]')
        expect(tracks[0].classes()).toContain('group-hover:[animation-play-state:paused]')
        expect(tracks[1].classes()).toContain('group-hover:[animation-play-state:paused]')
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
