import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import Result from './Result.vue'

const localeProvide = { [LOCALE_INJECTION_KEY]: en }

describe('Result.vue', () => {
    it('renders title and subTitle correctly', () => {
        const wrapper = mount(Result, {
            props: {
                title: 'Submission Successful',
                subTitle: 'Your application has been received.',
            },
            global: { provide: localeProvide },
        })

        expect(wrapper.text()).toContain('Submission Successful')
        expect(wrapper.text()).toContain('Your application has been received.')
    })

    it('renders different status icon container color correctly', () => {
        const successWrapper = mount(Result, {
            props: { status: 'success' },
            global: { provide: localeProvide },
        })
        const errorWrapper = mount(Result, {
            props: { status: 'error' },
            global: { provide: localeProvide },
        })

        // 成功状态底色应为 status-success 令牌
        const successIconContainer = successWrapper.get('[aria-hidden="true"] > div')
        expect(successIconContainer.classes()).toContain('bg-brutal-status-success')

        // 失败状态底色应为 status-error 令牌
        const errorIconContainer = errorWrapper.get('[aria-hidden="true"] > div')
        expect(errorIconContainer.classes()).toContain('bg-brutal-status-error')
    })

    it('renders extra action slot content correctly', () => {
        const wrapper = mount(Result, {
            slots: {
                extra: '<button class="btn-home">Go Home</button>',
            },
            global: { provide: localeProvide },
        })

        expect(wrapper.find('.btn-home').exists()).toBe(true)
        expect(wrapper.find('.btn-home').text()).toBe('Go Home')
    })

    it('renders plain variant without card chrome', () => {
        const wrapper = mount(Result, {
            props: { variant: 'plain' },
            global: { provide: localeProvide },
        })

        expect(wrapper.classes()).toContain('p-0')
        expect(wrapper.classes()).not.toContain('border-3')
    })

    it('links icon size to iconSize prop', () => {
        const wrapper = mount(Result, {
            props: { iconSize: 'lg' },
            global: { provide: localeProvide },
        })

        const icon = wrapper.find('svg')
        expect(icon.classes()).toContain('h-5')
        expect(icon.classes()).toContain('w-5')
    })

    it('supports empty status and h3 title tag', () => {
        const wrapper = mount(Result, {
            props: {
                status: 'empty',
                title: 'No results',
                titleAs: 'h3',
            },
            global: { provide: localeProvide },
        })

        expect(wrapper.find('h3').text()).toBe('No results')
        expect(wrapper.get('[aria-hidden="true"] > div').classes()).toContain('bg-brutal-accent')
    })

    it('has role status on root and aria-hidden on icon wrapper', () => {
        const wrapper = mount(Result, {
            props: { title: 'Loaded' },
            global: { provide: localeProvide },
        })
        expect(wrapper.attributes('role')).toBe('status')
        expect(wrapper.find('[aria-hidden="true"]').exists()).toBe(true)
    })
})
