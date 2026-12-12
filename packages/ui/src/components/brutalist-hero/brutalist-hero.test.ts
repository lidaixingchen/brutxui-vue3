import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import BrutalistHero from './BrutalistHero.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

describe('BrutalistHero', () => {
    it('renders with default props', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        expect(wrapper.find('h1').text()).toBe('Build Bold Interfaces Faster with BrutxUI')
    })

    it('shows custom title', () => {
        const wrapper = mount(BrutalistHero, {
            props: { title: 'Custom Hero Title' },
            ...localeProvide,
        })
        expect(wrapper.find('h1').text()).toBe('Custom Hero Title')
    })

    it('falls back to default title when title is empty string', () => {
        const wrapper = mount(BrutalistHero, {
            props: { title: '' },
            ...localeProvide,
        })
        expect(wrapper.find('h1').text()).toBe('Build Bold Interfaces Faster with BrutxUI')
    })

    it('shows subtitle when provided', () => {
        const wrapper = mount(BrutalistHero, {
            props: { subtitle: 'A custom subtitle' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('A custom subtitle')
    })

    it('does not render subtitle when not provided', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        const subtitleEl = wrapper.find('p.text-lg')
        expect(subtitleEl.exists()).toBe(false)
    })

    it('shows default primary CTA text', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        expect(wrapper.text()).toContain('Get Started Now')
    })

    it('shows default secondary CTA text', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        expect(wrapper.text()).toContain('View Component Registry')
    })

    it('shows custom primary CTA text', () => {
        const wrapper = mount(BrutalistHero, {
            props: { primaryCtaText: 'Start Free' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Start Free')
    })

    it('falls back to default primary CTA text when primaryCtaText is empty string', () => {
        const wrapper = mount(BrutalistHero, {
            props: { primaryCtaText: '' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Get Started Now')
    })

    it('shows custom secondary CTA text', () => {
        const wrapper = mount(BrutalistHero, {
            props: { secondaryCtaText: 'See Docs' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('See Docs')
    })

    it('emits primary-cta when primary button is clicked', async () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        const buttons = wrapper.findAll('button')
        const primaryButton = buttons.find(b => b.text().includes('Get Started Now'))
        expect(primaryButton).toBeTruthy()
        await primaryButton!.trigger('click')
        expect(wrapper.emitted('primary-cta')).toBeTruthy()
        expect(wrapper.emitted('primary-cta')!.length).toBe(1)
    })

    it('emits secondary-cta when secondary button is clicked', async () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        const buttons = wrapper.findAll('button')
        const secondaryButton = buttons.find(b => b.text().includes('View Component Registry'))
        expect(secondaryButton).toBeTruthy()
        await secondaryButton!.trigger('click')
        expect(wrapper.emitted('secondary-cta')).toBeTruthy()
        expect(wrapper.emitted('secondary-cta')!.length).toBe(1)
    })

    it('renders Neo-Brutalism UI badge', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        expect(wrapper.text()).toContain('Neo-Brutalism UI')
    })

    it('renders terminal code block', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        expect(wrapper.text()).toContain('pnpm dlx brutx-vue init')
        expect(wrapper.text()).toContain('pnpm dlx brutx-vue add button')
        expect(wrapper.text()).toContain('pnpm dlx brutx-vue add card dialog')
    })

    it('allows overriding terminal content via slot', () => {
        const wrapper = mount(BrutalistHero, {
            slots: { terminal: '<p class="custom-terminal">my terminal content</p>' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('my terminal content')
        expect(wrapper.text()).not.toContain('pnpm dlx brutx-vue init')
    })

    it('renders primary CTA icon with default lg size from shared iconSizeVariants', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        const ctaIcon = wrapper.find('button svg')
        expect(ctaIcon.classes()).toContain('h-5')
        expect(ctaIcon.classes()).toContain('w-5')
    })

    it('keeps badge chrome icon at fixed default size regardless of iconSize', () => {
        const wrapper = mount(BrutalistHero, {
            props: { iconSize: 'xl' },
            ...localeProvide,
        })
        const badgeIcon = wrapper.find('svg')
        expect(badgeIcon.classes()).toContain('h-4')
        expect(badgeIcon.classes()).toContain('w-4')
        expect(badgeIcon.classes()).not.toContain('h-6')
        const ctaIcon = wrapper.find('button svg')
        expect(ctaIcon.classes()).toContain('h-6')
        expect(ctaIcon.classes()).toContain('w-6')
    })

    it('applies custom class', () => {
        const wrapper = mount(BrutalistHero, {
            props: { class: 'my-hero' },
            ...localeProvide,
        })
        expect(wrapper.classes()).toContain('my-hero')
    })

    it('reserves space around decorative artwork inside a shrinkable grid column', () => {
        const wrapper = mount(BrutalistHero, { ...localeProvide })
        const grid = wrapper.get('h1').element.closest('.grid')!
        const visualColumn = grid.children[1] as HTMLElement
        const backing = visualColumn.querySelector('.absolute.inset-0')

        expect(grid.classList.contains('min-w-0')).toBe(true)
        expect(visualColumn.classList.contains('mx-5')).toBe(true)
        expect(visualColumn.classList.contains('min-w-0')).toBe(true)
        expect(backing?.classList.contains('translate-x-3')).toBe(true)
        expect(backing?.classList.contains('translate-y-3')).toBe(true)
    })
})
