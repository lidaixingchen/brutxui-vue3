import { mount } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import Badge from './Badge.vue'

const globalProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

describe('Badge', () => {
    it('renders with default variant and size', () => {
        const wrapper = mount(Badge)
        const classes = wrapper.classes()
        expect(classes).toContain('inline-flex')
        expect(classes).toContain('items-center')
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('font-bold')
        expect(classes).toContain('tracking-wide')
        expect(classes).toContain('transition-colors')
        expect(classes).toContain('bg-brutal-bg')
        expect(classes).toContain('text-brutal-fg')
        expect(classes).toContain('shadow-brutal-sm')
        expect(classes).toContain('px-3')
        expect(classes).toContain('py-1')
        expect(classes).toContain('text-sm')
    })

    describe('variant classes', () => {
        it('applies primary variant classes', () => {
            const wrapper = mount(Badge, { props: { variant: 'primary' } })
            expect(wrapper.classes()).toContain('bg-brutal-primary')
        })

        it('applies secondary variant classes', () => {
            const wrapper = mount(Badge, { props: { variant: 'secondary' } })
            expect(wrapper.classes()).toContain('bg-brutal-secondary')
        })

        it('applies accent variant classes', () => {
            const wrapper = mount(Badge, { props: { variant: 'accent' } })
            expect(wrapper.classes()).toContain('bg-brutal-accent')
        })

        it('applies danger variant classes', () => {
            const wrapper = mount(Badge, { props: { variant: 'danger' } })
            expect(wrapper.classes()).toContain('bg-brutal-destructive')
        })

        it('applies success variant classes', () => {
            const wrapper = mount(Badge, { props: { variant: 'success' } })
            expect(wrapper.classes()).toContain('bg-brutal-success')
        })

        it('applies outline variant classes', () => {
            const wrapper = mount(Badge, { props: { variant: 'outline' } })
            const classes = wrapper.classes()
            expect(classes).toContain('bg-transparent')
            expect(classes).toContain('text-brutal-fg')
        })

        it('applies subtle variant classes', () => {
            const subtleVariants: Record<string, string> = {
                'primary-subtle': 'bg-brutal-primary-subtle',
                'secondary-subtle': 'bg-brutal-secondary-subtle',
                'accent-subtle': 'bg-brutal-accent-subtle',
                'danger-subtle': 'bg-brutal-destructive-subtle',
                'success-subtle': 'bg-brutal-success-subtle',
                'info-subtle': 'bg-brutal-info-subtle',
            }
            Object.entries(subtleVariants).forEach(([variant, expectedBg]) => {
                const wrapper = mount(Badge, { props: { variant: variant as any } })
                expect(wrapper.classes()).toContain(expectedBg)
                expect(wrapper.classes()).toContain('text-brutal-fg')
                expect(wrapper.classes()).toContain('shadow-brutal-sm')
            })
        })
    })

    describe('size classes', () => {
        it('applies sm size classes', () => {
            const wrapper = mount(Badge, { props: { size: 'sm' } })
            const classes = wrapper.classes()
            expect(classes).toContain('px-2')
            expect(classes).toContain('py-0.5')
            expect(classes).toContain('text-xs')
        })

        it('applies default size classes', () => {
            const wrapper = mount(Badge, { props: { size: 'default' } })
            const classes = wrapper.classes()
            expect(classes).toContain('px-3')
            expect(classes).toContain('py-1')
            expect(classes).toContain('text-sm')
        })

        it('applies lg size classes', () => {
            const wrapper = mount(Badge, { props: { size: 'lg' } })
            const classes = wrapper.classes()
            expect(classes).toContain('px-4')
            expect(classes).toContain('py-1.5')
            expect(classes).toContain('text-base')
        })
    })

    it('renders slot content', () => {
        const wrapper = mount(Badge, {
            slots: { default: 'Hello Badge' },
        })
        expect(wrapper.text()).toBe('Hello Badge')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(Badge, {
            props: { class: 'custom-class' },
        })
        expect(wrapper.classes()).toContain('custom-class')
    })

    describe('closable', () => {
        it('does not render close button by default', () => {
            const wrapper = mount(Badge, { ...globalProvide })
            expect(wrapper.find('button[aria-label="Close"]').exists()).toBe(false)
        })

        it('renders close button when closable is true', () => {
            const wrapper = mount(Badge, {
                props: { closable: true },
                ...globalProvide,
            })
            expect(wrapper.find('button[aria-label="Close"]').exists()).toBe(true)
        })

        it('emits close event when close button clicked', async () => {
            const wrapper = mount(Badge, {
                props: { closable: true },
                ...globalProvide,
            })
            await wrapper.find('button[aria-label="Close"]').trigger('click')
            expect(wrapper.emitted('close')).toBeTruthy()
            expect(wrapper.emitted('close')!.length).toBe(1)
        })

        it('marks close icon as aria-hidden', () => {
            const wrapper = mount(Badge, {
                props: { closable: true },
                ...globalProvide,
            })
            const icon = wrapper.find('button[aria-label="Close"] svg')
            expect(icon.exists()).toBe(true)
            expect(icon.attributes('aria-hidden')).toBe('true')
        })
    })

    describe('dot', () => {
        it('does not render dot by default', () => {
            const wrapper = mount(Badge, { ...globalProvide })
            expect(wrapper.find('.rounded-full').exists()).toBe(false)
        })

        it('renders dot when dot is true', () => {
            const wrapper = mount(Badge, {
                props: { dot: true },
                ...globalProvide,
            })
            const dot = wrapper.find('.rounded-full.bg-current')
            expect(dot.exists()).toBe(true)
        })

        it('applies pulse animation when pulse is true', () => {
            const wrapper = mount(Badge, {
                props: { dot: true, pulse: true },
                ...globalProvide,
            })
            expect(wrapper.find('.rounded-full.bg-current.animate-brutal-badge-pulse').exists()).toBe(true)
        })

        it('does not apply pulse animation when pulse is false', () => {
            const wrapper = mount(Badge, {
                props: { dot: true, pulse: false },
                ...globalProvide,
            })
            expect(wrapper.find('.rounded-full.bg-current.animate-brutal-badge-pulse').exists()).toBe(false)
        })

        it('renders dot with pulse animation when only pulse is set (pulse implies dot)', () => {
            const wrapper = mount(Badge, {
                props: { pulse: true },
                ...globalProvide,
            })
            expect(wrapper.find('.rounded-full.bg-current.animate-brutal-badge-pulse').exists()).toBe(true)
        })
    })

    describe('dot size classes', () => {
        it('applies sm size dot classes', () => {
            const wrapper = mount(Badge, {
                props: { dot: true, size: 'sm' },
                ...globalProvide,
            })
            const dot = wrapper.find('.rounded-full.bg-current')
            expect(dot.classes()).toContain('h-1.5')
            expect(dot.classes()).toContain('w-1.5')
            expect(dot.classes()).toContain('me-1')
        })

        it('applies default size dot classes', () => {
            const wrapper = mount(Badge, {
                props: { dot: true, size: 'default' },
                ...globalProvide,
            })
            const dot = wrapper.find('.rounded-full.bg-current')
            expect(dot.classes()).toContain('h-2')
            expect(dot.classes()).toContain('w-2')
            expect(dot.classes()).toContain('me-1.5')
        })

        it('applies lg size dot classes', () => {
            const wrapper = mount(Badge, {
                props: { dot: true, size: 'lg' },
                ...globalProvide,
            })
            const dot = wrapper.find('.rounded-full.bg-current')
            expect(dot.classes()).toContain('h-2.5')
            expect(dot.classes()).toContain('w-2.5')
            expect(dot.classes()).toContain('me-2')
        })
    })

    it('图标徽标支持独立的关闭名称，空白名称恢复默认关联', async () => {
        const wrapper = mount(Badge, {
            props: { closable: true, closeAriaLabel: '  移除收藏  ' },
            slots: { icon: () => h('span', { 'aria-hidden': 'true' }, '★') },
            ...globalProvide,
        })
        expect(wrapper.get('button').attributes('aria-label')).toBe('移除收藏')
        expect(wrapper.get('button').attributes('aria-labelledby')).toBeUndefined()
        await wrapper.setProps({ closeAriaLabel: ' ' })
        expect(wrapper.get('button').attributes('aria-label')).toBe('Close')
        expect(wrapper.get('button').attributes('aria-labelledby')).toContain(wrapper.get('button').attributes('id'))
    })

    describe('icon slot', () => {
        it('图标随插槽实际内容挂载和移除，空插槽释放间距', async () => {
            const visible = ref(false)
            const wrapper = mount(Badge, {
                slots: { icon: () => visible.value ? h('span', '★') : null, default: () => '收藏' },
            })
            expect(wrapper.element.childElementCount).toBe(0)
            visible.value = true
            await nextTick()
            expect(wrapper.get('span.me-1\\.5').text()).toBe('★')
            visible.value = false
            await nextTick()
            expect(wrapper.element.childElementCount).toBe(0)
        })

        it('renders icon slot content', () => {
            const wrapper = mount(Badge, {
                slots: { icon: '<span class="custom-icon" />' },
                ...globalProvide,
            })
            expect(wrapper.find('.custom-icon').exists()).toBe(true)
        })

        it('applies logical end spacing for different sizes', () => {
            const defaultWrapper = mount(Badge, {
                slots: { icon: '<span class="custom-icon" />' },
                ...globalProvide,
            })
            const iconContainer = defaultWrapper.find('.custom-icon').element.parentElement
            expect(iconContainer?.className).toContain('me-1.5')

            const smWrapper = mount(Badge, {
                props: { size: 'sm' },
                slots: { icon: '<span class="custom-icon" />' },
                ...globalProvide,
            })
            const smIconContainer = smWrapper.find('.custom-icon').element.parentElement
            expect(smIconContainer?.className).toContain('me-1')

            const lgWrapper = mount(Badge, {
                props: { size: 'lg' },
                slots: { icon: '<span class="custom-icon" />' },
                ...globalProvide,
            })
            const lgIconContainer = lgWrapper.find('.custom-icon').element.parentElement
            expect(lgIconContainer?.className).toContain('me-2')
        })
    })
})
