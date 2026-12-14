import { mount } from '@vue/test-utils'
import { afterEach } from 'vitest'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import HeaderSection from './HeaderSection.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const mockNavItems = [
    { label: 'Home', href: '/' },
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
]

describe('HeaderSection', () => {
    afterEach(() => {
        // Teleport 渲染的 dialog/sheet 残留在 body，测试间需清理避免串扰
        document.body.innerHTML = ''
    })
    it('renders with default props', () => {
        const wrapper = mount(HeaderSection, { ...localeProvide })
        expect(wrapper.find('header').exists()).toBe(true)
    })

    it('renders custom logo text', () => {
        const wrapper = mount(HeaderSection, {
            props: { logoText: 'MyBrand' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('MyBrand')
    })

    it('renders destination items as links and action items as buttons', async () => {
        const wrapper = mount(HeaderSection, {
            props: { navItems: [...mockNavItems, { label: 'Open settings' }] },
            ...localeProvide,
        })
        const nav = wrapper.get('nav')

        expect(nav.findAll('a').map(link => [link.text(), link.attributes('href')])).toEqual(
            mockNavItems.map(({ label, href }) => [label, href]),
        )
        const action = nav.get('button')
        expect(action.text()).toBe('Open settings')
        await action.trigger('click')
        expect(wrapper.emitted('nav-click')).toEqual([[mockNavItems.length]])
    })

    it('uses navigation links for web and contact destinations', () => {
        const links = ['https://example.com', 'mailto:team@example.com', 'tel:+123456789', '../support', '#contact']
        const wrapper = mount(HeaderSection, {
            props: { navItems: [
                ...links.map(href => ({ label: href, href })),
                { label: 'Unavailable', href: 'data:text/plain,placeholder' },
            ] },
            ...localeProvide,
        })
        const nav = wrapper.get('nav')

        expect(nav.findAll('a').map(link => link.attributes('href'))).toEqual(links)
        expect(nav.get('button').text()).toBe('Unavailable')
    })

    it('renders CTA button text', () => {
        const wrapper = mount(HeaderSection, {
            props: { ctaText: 'Sign Up' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Sign Up')
    })

    it('renders with empty nav items', () => {
        const wrapper = mount(HeaderSection, {
            props: { navItems: [] },
            ...localeProvide,
        })
        expect(wrapper.find('header').exists()).toBe(true)
    })

    it('applies custom class', () => {
        const wrapper = mount(HeaderSection, {
            props: { class: 'my-header' },
            ...localeProvide,
        })
        expect(wrapper.find('header').classes()).toContain('my-header')
    })

    it('renders header slot', () => {
        const wrapper = mount(HeaderSection, {
            slots: { header: '<div class="custom-logo">Custom Logo</div>' },
            ...localeProvide,
        })
        expect(wrapper.find('.custom-logo').exists()).toBe(true)
    })

    it('renders footer slot', () => {
        const wrapper = mount(HeaderSection, {
            slots: { footer: '<div class="custom-cta">Custom CTA</div>' },
            ...localeProvide,
        })
        expect(wrapper.find('.custom-cta').exists()).toBe(true)
    })

    it('renders default slot', () => {
        const wrapper = mount(HeaderSection, {
            slots: { default: '<nav class="custom-nav">Custom Nav</nav>' },
            ...localeProvide,
        })
        expect(wrapper.find('.custom-nav').exists()).toBe(true)
    })

    it('has sticky header styling', () => {
        const wrapper = mount(HeaderSection, { ...localeProvide })
        const header = wrapper.find('header')
        expect(header.classes()).toContain('sticky')
        expect(header.classes()).toContain('border-b-3')
        expect(header.classes()).toContain('border-brutal')
    })

    it('uses available container width for the inline navigation and menu trigger', () => {
        const wrapper = mount(HeaderSection, {
            props: { navItems: mockNavItems },
            ...localeProvide,
        })

        expect(wrapper.find('.header-section-inner').classes()).toContain('@container/header-section')
        expect(wrapper.find('.header-section-nav').classes()).toContain('@4xl/header-section:flex')
        expect(wrapper.find('.header-section-menu-trigger').classes()).toContain('@4xl/header-section:hidden')
        expect(wrapper.find('.header-section-brand').classes()).toContain('basis-40')
    })

    it('lets the CTA grow when its text wraps', () => {
        const wrapper = mount(HeaderSection, {
            props: { ctaText: '立即开始使用' },
            ...localeProvide,
        })

        const cta = wrapper.find('.header-section-cta')
        expect(cta.classes()).toContain('h-auto')
        expect(cta.classes()).toContain('min-h-9')
        expect(cta.classes()).not.toContain('hidden')
    })

    it('opens mobile menu via trigger button (DialogTrigger)', async () => {
        const wrapper = mount(HeaderSection, {
            props: { navItems: mockNavItems },
            ...localeProvide,
        })
        const trigger = wrapper.find('button.header-section-menu-trigger')
        await trigger.trigger('click')
        await new Promise(resolve => setTimeout(resolve))

        expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    })

    it('closes sheet and emits nav-click when mobile nav item clicked', async () => {
        const wrapper = mount(HeaderSection, {
            props: { navItems: mockNavItems },
            ...localeProvide,
        })
        await wrapper.find('button.header-section-menu-trigger').trigger('click')
        await new Promise(resolve => setTimeout(resolve))

        const dialog = document.body.querySelector('[role="dialog"]')!
        const homeLink = dialog.querySelector<HTMLAnchorElement>('nav a[href="/"]')!
        const click = new MouseEvent('click', { bubbles: true, cancelable: true })
        click.preventDefault()
        homeLink.dispatchEvent(click)
        await new Promise(resolve => setTimeout(resolve))

        expect(wrapper.emitted('nav-click')).toBeTruthy()
        expect(wrapper.emitted('nav-click')![0]).toEqual([0])
        expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    })
})
