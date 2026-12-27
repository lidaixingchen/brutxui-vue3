import { mount } from '@vue/test-utils'
import Kbd from './Kbd.vue'

describe('Kbd', () => {
    it('renders as kbd element', () => {
        const wrapper = mount(Kbd)
        expect(wrapper.element.tagName).toBe('KBD')
    })

    it('把语言、方向和说明关联到原生键帽', () => {
        const attrs = { id: 'save-key', lang: 'en', dir: 'ltr', 'aria-describedby': 'save-help' } as const
        const wrapper = mount(Kbd, { props: attrs, slots: { default: 'Ctrl' } })
        expect(wrapper.get('kbd').attributes()).toMatchObject(attrs)
    })

    it('applies default md size classes', () => {
        const wrapper = mount(Kbd)
        const classes = wrapper.classes()
        expect(classes).toContain('px-2')
        expect(classes).toContain('py-1')
        expect(classes).toContain('text-sm')
        expect(classes).toContain('min-w-7')
    })

    it('applies sm size classes', () => {
        const wrapper = mount(Kbd, {
            props: { size: 'sm' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('px-1.5')
        expect(classes).toContain('py-0.5')
        expect(classes).toContain('text-xs')
        expect(classes).toContain('min-w-5')
    })

    it('applies lg size classes', () => {
        const wrapper = mount(Kbd, {
            props: { size: 'lg' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('px-3')
        expect(classes).toContain('py-1.5')
        expect(classes).toContain('text-base')
        expect(classes).toContain('min-w-9')
    })

    it('renders slot content', () => {
        const wrapper = mount(Kbd, {
            slots: { default: 'Ctrl' },
        })
        expect(wrapper.text()).toBe('Ctrl')
    })

    it('applies custom class', () => {
        const wrapper = mount(Kbd, {
            props: { class: 'my-kbd' },
        })
        expect(wrapper.classes()).toContain('my-kbd')
    })

    it('has base brutal classes', () => {
        const wrapper = mount(Kbd)
        const classes = wrapper.classes()
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('rounded-brutal')
        expect(classes).toContain('shadow-brutal-sm')
    })

    it('applies default variant classes', () => {
        const wrapper = mount(Kbd)
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-muted')
        expect(classes).toContain('text-brutal-fg')
    })

    it('applies primary variant classes', () => {
        const wrapper = mount(Kbd, {
            props: { variant: 'primary' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-primary')
        expect(classes).toContain('text-brutal-primary-foreground')
    })

    it('applies secondary variant classes', () => {
        const wrapper = mount(Kbd, {
            props: { variant: 'secondary' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-secondary')
        expect(classes).toContain('text-brutal-secondary-foreground')
    })

    it('applies accent variant classes', () => {
        const wrapper = mount(Kbd, {
            props: { variant: 'accent' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-accent')
        expect(classes).toContain('text-brutal-accent-foreground')
    })

    it('combines variant and size', () => {
        const wrapper = mount(Kbd, {
            props: { variant: 'primary', size: 'lg' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-primary')
        expect(classes).toContain('text-brutal-primary-foreground')
        expect(classes).toContain('px-3')
        expect(classes).toContain('text-base')
    })

    it('merges conflicting classes with tailwind-merge (custom class wins)', () => {
        const wrapper = mount(Kbd, {
            props: { class: 'text-red-500' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('text-red-500')
        expect(classes).not.toContain('text-brutal-fg')
    })

    it('keeps variant class when custom class does not conflict', () => {
        const wrapper = mount(Kbd, {
            props: { variant: 'primary', class: 'custom-kbd' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-primary')
        expect(classes).toContain('custom-kbd')
    })

    it('handles undefined and empty class props', () => {
        const wrapper = mount(Kbd, {
            props: { class: undefined },
        })
        expect(wrapper.classes()).toContain('bg-brutal-muted')

        const wrapper2 = mount(Kbd, {
            props: { class: '' },
        })
        expect(wrapper2.classes()).toContain('bg-brutal-muted')
    })
})

describe('Kbd 3D 机械键帽', () => {
    it('底边加厚形成键帽侧面（border-3 基座 + border-b-4）', () => {
        const wrapper = mount(Kbd)
        expect(wrapper.classes()).toContain('border-b-4')
        expect(wrapper.classes()).toContain('border-3')
    })

    it('等宽标签可随容器宽度换行', () => {
        const wrapper = mount(Kbd)
        expect(wrapper.classes()).toEqual(expect.arrayContaining([
            'font-mono', 'font-bold', 'tracking-normal', 'max-w-full', 'wrap-anywhere',
        ]))
    })

    it('backlit 变体应用恒黑底与 accent 背光字符令牌', () => {
        const wrapper = mount(Kbd, { props: { variant: 'backlit' } })
        expect(wrapper.classes()).toContain('bg-brutal-black')
        expect(wrapper.classes()).toContain('text-[color-mix(in_srgb,var(--brutal-accent),var(--brutal-kbd-backlight-glow,var(--brutal-bg))_20%)]')
        expect(wrapper.classes()).not.toContain('bg-brutal-muted')
    })

    it('背光键帽保留主题轮廓和按压内阴影', () => {
        const wrapper = mount(Kbd, { props: { variant: 'backlit' } })
        expect(wrapper.classes()).toContain('border-b-4')
        expect(wrapper.classes()).toContain('border-brutal')
        expect(wrapper.classes()).toContain('active:shadow-brutal-inset')
    })
})
