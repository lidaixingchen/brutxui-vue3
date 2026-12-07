import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import FooterSection from './FooterSection.vue'
import type { FooterLinkGroup } from './types'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const mockLinkGroups: FooterLinkGroup[] = [
    {
        title: 'Product',
        links: [
            { label: 'Features', href: '/features' },
            { label: 'Pricing', href: '/pricing' },
        ],
    },
    {
        title: 'Company',
        links: [
            { label: 'About', href: '/about' },
            { label: 'Blog', href: '/blog' },
        ],
    },
    {
        title: 'Support',
        links: [
            { label: 'Help Center', href: '/help' },
            { label: 'Contact', href: '/contact' },
        ],
    },
]

describe('FooterSection', () => {
    it('renders with default props', () => {
        const wrapper = mount(FooterSection, { ...localeProvide })
        expect(wrapper.find('footer').exists()).toBe(true)
    })

    it('renders custom logo text', () => {
        const wrapper = mount(FooterSection, {
            props: { logoText: 'MyBrand' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('MyBrand')
    })

    it('renders custom description', () => {
        const wrapper = mount(FooterSection, {
            props: { description: 'Building bold interfaces.' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Building bold interfaces.')
    })

    it('renders link groups', () => {
        const wrapper = mount(FooterSection, {
            props: { linkGroups: mockLinkGroups },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Product')
        expect(wrapper.text()).toContain('Company')
        expect(wrapper.text()).toContain('Support')
    })

    it('renders link labels', () => {
        const wrapper = mount(FooterSection, {
            props: { linkGroups: mockLinkGroups },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Features')
        expect(wrapper.text()).toContain('Pricing')
        expect(wrapper.text()).toContain('About')
        expect(wrapper.text()).toContain('Blog')
    })

    it('renders custom copyright', () => {
        const wrapper = mount(FooterSection, {
            props: { copyright: '© 2026 MyBrand. All rights reserved.' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('© 2026 MyBrand. All rights reserved.')
    })

    it('renders with empty link groups', () => {
        const wrapper = mount(FooterSection, {
            props: { linkGroups: [] },
            ...localeProvide,
        })
        expect(wrapper.find('footer').exists()).toBe(true)
    })

    it('applies custom class', () => {
        const wrapper = mount(FooterSection, {
            props: { class: 'my-footer' },
            ...localeProvide,
        })
        expect(wrapper.find('footer').classes()).toContain('my-footer')
    })

    it('renders header slot', () => {
        const wrapper = mount(FooterSection, {
            slots: { header: '<div class="custom-header">Custom Header</div>' },
            ...localeProvide,
        })
        expect(wrapper.find('.custom-header').exists()).toBe(true)
    })

    it('renders footer slot', () => {
        const wrapper = mount(FooterSection, {
            slots: { footer: '<div class="custom-footer">Custom Footer</div>' },
            ...localeProvide,
        })
        expect(wrapper.find('.custom-footer').exists()).toBe(true)
    })

    it('renders default slot', () => {
        const wrapper = mount(FooterSection, {
            slots: { default: '<div class="custom-content">Custom Content</div>' },
            ...localeProvide,
        })
        expect(wrapper.find('.custom-content').exists()).toBe(true)
    })

    it('has border styling', () => {
        const wrapper = mount(FooterSection, { ...localeProvide })
        const footer = wrapper.find('footer')
        expect(footer.classes()).toContain('border-t-3')
        expect(footer.classes()).toContain('border-brutal')
    })

    it('preserves supported web and contact destinations', () => {
        const links: FooterLinkGroup['links'] = [
            { label: 'Web', href: 'https://example.com/docs' },
            { label: 'Site', href: '/features' },
            { label: 'Relative', href: '../pricing' },
            { label: 'Search', href: '?category=components' },
            { label: 'Directory', href: '#support' },
            { label: 'Email', href: 'mailto:help@example.com' },
            { label: 'Phone', href: 'tel:+12025550100' },
            { label: 'External', href: '//example.com' },
        ]
        const wrapper = mount(FooterSection, {
            props: { linkGroups: [{ title: 'Destinations', links }] },
            ...localeProvide,
        })

        expect(wrapper.findAll('a').map(anchor => anchor.attributes('href'))).toEqual(links.map(link => link.href))
    })

    it('renders button actions for malformed and unsupported destinations', async () => {
        const wrapper = mount(FooterSection, {
            props: {
                linkGroups: [{
                    title: 'Actions',
                    links: [
                        { label: 'Malformed web link', href: 'https://' },
                        { label: 'Unsupported protocol', href: 'custom:settings' },
                        { label: 'Blank address', href: ' ' },
                    ],
                }],
            },
            ...localeProvide,
        })

        expect(wrapper.findAll('a')).toHaveLength(0)
        const buttons = wrapper.findAll('button')
        expect(buttons.map(button => button.text())).toEqual(['Malformed web link', 'Unsupported protocol', 'Blank address'])
        await buttons[1].trigger('click')
        expect(wrapper.emitted('link-click')?.[0][0]).toMatchObject({ groupIndex: 0, linkIndex: 1 })
    })

    it('emits link-click with indexes and event for anchor links', async () => {
        const wrapper = mount(FooterSection, {
            props: { linkGroups: mockLinkGroups },
            ...localeProvide,
        })
        const link = wrapper.find('a[href="/features"]')
        await link.trigger('click')

        const events = wrapper.emitted('link-click')
        expect(events).toHaveLength(1)
        const payload = events![0][0] as { groupIndex: number; linkIndex: number; event: MouseEvent }
        expect(payload).toMatchObject({ groupIndex: 0, linkIndex: 0 })
        expect(payload.event).toBeInstanceOf(MouseEvent)
    })

    it('emits link-click for links without href (button branch)', async () => {
        const linkGroups: FooterLinkGroup[] = [
            {
                title: 'Actions',
                links: [
                    { label: 'No Href Link' },
                    { label: 'Href Link', href: '/go' },
                ],
            },
        ]
        const wrapper = mount(FooterSection, {
            props: { linkGroups },
            ...localeProvide,
        })
        const button = wrapper.findAll('button').find(b => b.text() === 'No Href Link')!
        await button.trigger('click')

        const events = wrapper.emitted('link-click')
        expect(events).toHaveLength(1)
        const payload = events![0][0] as { groupIndex: number; linkIndex: number; event: MouseEvent }
        expect(payload).toMatchObject({ groupIndex: 0, linkIndex: 0 })
        expect(payload.event).toBeInstanceOf(MouseEvent)
    })

    it('applies root layout classes and merges custom class', () => {
        const wrapper = mount(FooterSection, {
            props: { class: 'custom-footer' },
            ...localeProvide,
        })
        const footer = wrapper.find('footer')
        expect(footer.classes()).toContain('w-full')
        expect(footer.classes()).toContain('bg-brutal-bg')
        expect(footer.classes()).toContain('border-t-3')
        expect(footer.classes()).toContain('border-brutal')
        expect(footer.classes()).toContain('custom-footer')
    })
})

