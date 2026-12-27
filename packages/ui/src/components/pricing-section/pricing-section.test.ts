import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import PricingSection from './PricingSection.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

describe('PricingSection', () => {
    const mockPlans = [
        {
            name: 'Basic',
            price: '$9',
            description: 'For beginners',
            features: ['1 project', 'Basic support'],
            ctaText: 'Start Basic',
            variant: 'default' as const,
        },
        {
            name: 'Pro',
            price: '$29',
            description: 'For professionals',
            features: ['Unlimited projects', 'Priority support', 'Custom themes'],
            ctaText: 'Go Pro',
            popular: true,
            variant: 'primary' as const,
        },
        {
            name: 'Team',
            price: '$99',
            description: 'For teams',
            features: ['Everything in Pro', 'Team management', 'SSO'],
            ctaText: 'Contact Sales',
            variant: 'secondary' as const,
        },
    ]

    const subscriptionPlans = [
        {
            name: 'Starter',
            description: 'For side projects',
            priceMonthly: '$0',
            priceAnnually: '$0',
            features: [
                { text: '5 components', included: true },
                { text: 'Priority updates', included: false },
            ],
            buttonText: 'Get Started',
            buttonVariant: 'outline' as const,
        },
        {
            name: 'Pro',
            description: 'For professionals',
            priceMonthly: '$19',
            priceAnnually: '$15',
            features: [
                { text: 'All components', included: true },
                { text: 'Priority updates', included: true },
            ],
            popular: true,
            buttonText: 'Go Pro',
            buttonVariant: 'primary' as const,
        },
    ]

    it('隐藏周期切换时金额沿用实际计费单位，询价方案只显示联系操作', () => {
        const common = { features: [], description: 'Details', ctaText: 'Select' }
        const wrapper = mount(PricingSection, {
            ...localeProvide,
            props: {
                defaultBilling: 'annually',
                billingMode: 'none',
                plans: [
                    { ...common, name: 'Annual', priceAnnually: '$21' },
                    { ...common, name: 'Monthly', priceMonthly: '$24' },
                    { ...common, name: 'Both', priceMonthly: '$31', priceAnnually: '$28' },
                    { ...common, name: 'Once', price: '$180', priceAnnually: '$14' },
                    { ...common, name: 'Quote', price: '  ' },
                ],
            },
        })
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
        const cards = wrapper.findAll('[role="listitem"]')
        expect(cards.map(card => card.find('span.text-sm').exists() ? card.get('span.text-sm').text() : '')).toEqual([
            '/mo (billed annually)', '/mo', '/mo (billed annually)', '/ lifetime', '',
        ])
        expect(cards[2].text()).toContain('$28')
        expect(cards[3].text()).toContain('$180')
    })

    it('按钮关联方案与当前金额，默认文案包含名称，方案标记优先', async () => {
        const wrapper = mount(PricingSection, {
            ...localeProvide,
            props: {
                plans: [{
                    name: 'Ink', description: 'Letters', priceMonthly: '$19', priceAnnually: '$15',
                    features: [], buttonText: ' ', popular: true, badge: 'For writers',
                }],
            },
        })
        const item = wrapper.get('[role="listitem"]')
        expect(item.text()).toContain('For writers')
        const button = item.get('button')
        expect(button.text()).toBe('Choose Ink')
        const description = () => button.attributes('aria-describedby')!.split(' ').map(id => wrapper.get('#' + id).text())
        expect(description()).toEqual(['Ink', '$19/mo'])
        const panel = wrapper.get('[role="tabpanel"]')
        for (const tab of wrapper.findAll('[role="tab"]')) {
            expect(tab.attributes('aria-controls')).toBe(panel.attributes('id'))
            await tab.trigger('click')
            expect(panel.attributes('aria-labelledby')).toBe(tab.attributes('id'))
        }
        expect(description()).toEqual(['Ink', '$15/mo (billed annually)'])
        await button.trigger('click')
        expect(wrapper.emitted('plan-select')).toEqual([['Ink']])
    })

    it('renders with default props', () => {
        const wrapper = mount(PricingSection, { ...localeProvide })
        expect(wrapper.find('h2').text()).toBe('Simple, Transparent Brutalist Plans')
    })

    it('renders with plans prop', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        expect(wrapper.get('[role="list"]').attributes('aria-label')).toBe(wrapper.get('h2').text())
        const cards = wrapper.findAll('[role="listitem"]')
        expect(cards.length).toBe(3)
    })

    it('shows plan names', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Basic')
        expect(wrapper.text()).toContain('Pro')
        expect(wrapper.text()).toContain('Team')
    })

    it('shows plan prices', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('$9')
        expect(wrapper.text()).toContain('$29')
        expect(wrapper.text()).toContain('$99')
    })

    it('shows plan features', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('1 project')
        expect(wrapper.text()).toContain('Priority support')
        expect(wrapper.text()).toContain('Team management')
    })

    it('shows popular badge for popular plans', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Most Popular Tier')
    })

    it('renders custom title', () => {
        const wrapper = mount(PricingSection, {
            props: { title: 'Custom Pricing Title' },
            ...localeProvide,
        })
        expect(wrapper.find('h2').text()).toBe('Custom Pricing Title')
    })

    it('renders subtitle when provided', () => {
        const wrapper = mount(PricingSection, {
            props: { subtitle: 'Choose your plan' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Choose your plan')
    })

    it('does not render subtitle when not provided', () => {
        const wrapper = mount(PricingSection, { ...localeProvide })
        // Check that subtitle paragraph is not directly under the header div
        const headerDiv = wrapper.find('.text-center.mb-10')
        const subtitleInHeader = headerDiv.find('p.text-brutal-muted-foreground')
        expect(subtitleInHeader.exists()).toBe(false)
    })

    it('renders with empty plans array', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: [] },
            ...localeProvide,
        })
        const cards = wrapper.findAll('[role="listitem"]')
        expect(cards.length).toBe(0)
    })

    it('shows lifetime pricing label', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('/ lifetime')
    })

    it('supports subscription pricing with billing toggle', async () => {
        const wrapper = mount(PricingSection, {
            props: { plans: subscriptionPlans, billingMode: 'toggle' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('$19')
        expect(wrapper.text()).toContain('/mo')

        const annualButton = wrapper.findAll('button').find(button => button.text() === 'Annually')
        await annualButton!.trigger('click')

        expect(wrapper.text()).toContain('$15')
        expect(wrapper.text()).toContain('billed annually')
    })

    it('follows the controlled billing value while requesting keyboard updates', async () => {
        const wrapper = mount(PricingSection, {
            props: { plans: subscriptionPlans, modelValue: 'monthly' },
            ...localeProvide,
        })
        const monthly = wrapper.get('[role="tab"][aria-selected="true"]')
        await monthly.trigger('keydown', { key: 'End' })
        expect(wrapper.emitted('update:modelValue')).toEqual([['annually']])
        expect(monthly.attributes('aria-selected')).toBe('true')
        expect(wrapper.text()).toContain('$19')

        await wrapper.setProps({ modelValue: 'annually' })
        expect(wrapper.get('[role="tab"][aria-selected="true"]').text()).toBe('Annually')
        expect(wrapper.text()).toContain('$15')
    })

    it('keeps lifetime labels for one-time plans when annual billing is selected', async () => {
        const wrapper = mount(PricingSection, {
            props: {
                plans: [
                    ...subscriptionPlans,
                    {
                        name: 'Lifetime',
                        description: 'One-time purchase',
                        price: '$99',
                        features: ['Lifetime access'],
                        buttonText: 'Buy once',
                    },
                ],
                billingMode: 'toggle',
            },
            ...localeProvide,
        })

        const annualButton = wrapper.findAll('button').find(button => button.text() === 'Annually')
        await annualButton!.trigger('click')

        const lifetimeCard = wrapper.findAll('[role="listitem"]').find(card => card.text().includes('Lifetime'))
        expect(lifetimeCard?.find('span.text-sm').text()).toBe('/ lifetime')
    })

    it('auto-enables billing toggle when requested and subscription prices exist', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: subscriptionPlans, billingMode: 'auto' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Monthly')
        expect(wrapper.text()).toContain('Annually')
    })

    it('renders excluded subscription features as unavailable', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: subscriptionPlans, billingMode: 'toggle' },
            ...localeProvide,
        })
        const unavailableFeature = wrapper.find('.line-through')
        expect(unavailableFeature.exists()).toBe(true)
        expect(unavailableFeature.text()).toBe('Priority updates')
    })

    it('renders included and excluded features with distinct markers', () => {
        const wrapper = mount(PricingSection, {
            props: { plans: subscriptionPlans, billingMode: 'toggle' },
            ...localeProvide,
        })
        const markers = wrapper.findAll('li > span[aria-hidden="true"]')

        expect(markers.map(marker => marker.text())).toEqual(['✓', '[ ]', '✓', '✓'])
        expect(wrapper.findAll('li .sr-only').map(label => label.text())).toEqual([
            'Includes', 'Excludes', 'Includes', 'Includes',
        ])
    })

    it('emits plan-select when plan button is clicked', async () => {
        const wrapper = mount(PricingSection, {
            props: { plans: mockPlans },
            ...localeProvide,
        })
        const basicButton = wrapper.findAll('button').find(button => button.text() === 'Start Basic')
        await basicButton!.trigger('click')
        expect(wrapper.emitted('plan-select')).toEqual([['Basic']])
    })

    it('applies custom class', () => {
        const wrapper = mount(PricingSection, {
            props: { class: 'my-pricing' },
            ...localeProvide,
        })
        expect(wrapper.classes()).toContain('my-pricing')
    })

    describe('preset="saas"', () => {
        it('renders built-in three-tier plans when plans not provided', () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            const cards = wrapper.findAll('[role="listitem"]')
            expect(cards.length).toBe(3)
            expect(wrapper.text()).toContain('Starter')
            expect(wrapper.text()).toContain('Pro')
            expect(wrapper.text()).toContain('Enterprise')
        })

        it('falls back to saasTitle when title not provided', () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            expect(wrapper.find('h2').text()).toBe('Simple, Unapologetic Pricing')
        })

        it('uses saasMostPopular as popular badge text', () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            expect(wrapper.text()).toContain('MOST POPULAR')
        })

        it('defaults billingMode to toggle', () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            expect(wrapper.text()).toContain('Monthly')
            expect(wrapper.text()).toContain('Annually')
        })

        it('shows monthly prices by default', () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            expect(wrapper.text()).toContain('$19')
            expect(wrapper.text()).toContain('/mo')
        })

        it('switches to annual prices when annually toggle is clicked', async () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            const annualButton = wrapper.findAll('button').find(b => b.text() === 'Annually')
            await annualButton!.trigger('click')
            expect(wrapper.text()).toContain('$15')
            expect(wrapper.text()).toContain('billed annually')
        })

        it('prefers user-provided plans over preset defaults', () => {
            const wrapper = mount(PricingSection, {
                props: {
                    preset: 'saas',
                    plans: [
                        {
                            name: 'Custom Plan',
                            priceMonthly: '$99',
                            priceAnnually: '$89',
                            description: 'Custom',
                            features: ['Custom feature'],
                            buttonText: 'Buy',
                            buttonVariant: 'primary' as const,
                        },
                    ],
                },
                ...localeProvide,
            })
            const cards = wrapper.findAll('[role="listitem"]')
            expect(cards.length).toBe(1)
            expect(wrapper.text()).toContain('Custom Plan')
            expect(wrapper.text()).not.toContain('Starter')
        })

        it('allows overriding title while using preset plans', () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas', title: 'Custom SaaS Title' },
                ...localeProvide,
            })
            expect(wrapper.find('h2').text()).toBe('Custom SaaS Title')
            expect(wrapper.findAll('[role="listitem"]').length).toBe(3)
        })

        it('emits plan-select when preset plan button is clicked', async () => {
            const wrapper = mount(PricingSection, {
                props: { preset: 'saas' },
                ...localeProvide,
            })
            const proButton = wrapper.findAll('button').find(button => button.text() === 'Go Pro')
            await proButton!.trigger('click')
            expect(wrapper.emitted('plan-select')).toEqual([['Pro']])
        })

        it('applies root layout classes and merges custom class', () => {
            const wrapper = mount(PricingSection, {
                props: { class: 'custom-pricing-section' },
                ...localeProvide,
            })
            expect(wrapper.classes()).toContain('w-full')
            expect(wrapper.classes()).toContain('max-w-5xl')
            expect(wrapper.classes()).toContain('mx-auto')
            expect(wrapper.classes()).toContain('custom-pricing-section')
        })
    })
})

