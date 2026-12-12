import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import DashboardShell from './DashboardShell.vue'
import {
    dashboardSidebarVariants,
    dashboardShellVariants,
    dashboardHeaderVariants,
    dashboardMainVariants,
} from './dashboard-shell-variants'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

function mockMatchMedia(matches: boolean): void {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia
}

describe('DashboardShell', () => {
    let originalMatchMedia: typeof window.matchMedia

    beforeEach(() => {
        originalMatchMedia = window.matchMedia
    })

    afterEach(() => {
        window.matchMedia = originalMatchMedia
    })

    it('renders with default props', () => {
        const wrapper = mount(DashboardShell, { ...localeProvide })
        expect(wrapper.find('aside').exists()).toBe(true)
        expect(wrapper.find('header').exists()).toBe(true)
        expect(wrapper.find('main').exists()).toBe(true)
    })

    it('hides email when userEmail is not provided', () => {
        const wrapper = mount(DashboardShell, { ...localeProvide })
        expect(wrapper.text()).not.toContain('user@example.com')
    })

    it('shows custom user email', () => {
        const wrapper = mount(DashboardShell, {
            props: { userEmail: 'test@example.com' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('test@example.com')
    })

    it('renders default slot content', () => {
        const wrapper = mount(DashboardShell, {
            slots: { default: '<p>Main content</p>' },
            ...localeProvide,
        })
        expect(wrapper.find('main').text()).toBe('Main content')
    })

    it('renders sidebar slot content', () => {
        const wrapper = mount(DashboardShell, {
            slots: { sidebar: '<a href="#">Dashboard</a>' },
            ...localeProvide,
        })
        expect(wrapper.find('nav').text()).toBe('Dashboard')
    })

    it('renders header slot content', () => {
        const wrapper = mount(DashboardShell, {
            slots: { header: '<span>Header content</span>' },
            ...localeProvide,
        })
        expect(wrapper.find('header').text()).toContain('Header content')
    })

    it('emits sign-out when sign out button is clicked', async () => {
        const wrapper = mount(DashboardShell, {
            props: { userEmail: 'test@example.com' },
            ...localeProvide,
        })
        const signOutButton = wrapper.findAll('button').find(b => b.text() === 'Sign out')
        expect(signOutButton).toBeTruthy()
        expect(signOutButton!.classes()).toContain('[--brutal-destructive-text-color-weight:35%]')
        expect(signOutButton!.classes()).toContain('text-[color-mix(in_srgb,var(--brutal-destructive)_var(--brutal-destructive-text-color-weight),var(--brutal-fg))]')
        await signOutButton!.trigger('click')
        expect(wrapper.emitted('sign-out')).toBeTruthy()
        expect(wrapper.emitted('sign-out')!.length).toBe(1)
    })

    it('renders localized brand text in sidebar', () => {
        const wrapper = mount(DashboardShell, { ...localeProvide })
        expect(wrapper.find('aside').text()).toContain('BrutxUI')
    })

    it('applies custom class', () => {
        const wrapper = mount(DashboardShell, {
            props: { class: 'my-shell' },
            ...localeProvide,
        })
        expect(wrapper.classes()).toContain('my-shell')
    })

    it('keeps the desktop sidebar open without a toggle', () => {
        const wrapper = mount(DashboardShell, { ...localeProvide })
        const aside = wrapper.find('aside')
        expect(aside.classes()).toContain('w-64')
        expect(aside.classes()).toContain('p-4')
        expect(aside.classes()).toContain('border-r-3')
        expect(wrapper.find('header button').exists()).toBe(false)
    })

    describe('mobile viewport', () => {
        function mountMobileShell() {
            const host = document.body.appendChild(document.createElement('div'))
            const wrapper = mount(DashboardShell, { ...localeProvide, attachTo: host })
            onTestFinished(() => {
                wrapper.unmount()
                host.remove()
            })
            return wrapper
        }

        beforeEach(() => {
            mockMatchMedia(false)
        })

        it('starts closed on mobile without sidebar tab stops', async () => {
            const wrapper = mountMobileShell()
            await nextTick()
            expect(wrapper.get('aside').isVisible()).toBe(false)
        })

        it('links the toggle to the sidebar and updates its expanded state', async () => {
            const wrapper = mountMobileShell()
            await nextTick()
            const toggle = wrapper.get('header button')
            expect(toggle.attributes('aria-expanded')).toBe('false')

            await toggle.trigger('click')
            expect(toggle.attributes('aria-expanded')).toBe('true')
            expect(toggle.attributes('aria-controls')).toBe(wrapper.get('[role="dialog"]').attributes('id'))
        })

        it('opens a labeled modal sidebar and displays its overlay', async () => {
            const wrapper = mountMobileShell()
            await nextTick()
            await wrapper.find('header button').trigger('click')
            await nextTick()
            const dialog = wrapper.get('[role="dialog"]')
            expect(dialog.attributes('aria-modal')).toBe('true')
            expect(dialog.find('button[aria-label="Close navigation"]').exists()).toBe(true)
            expect(wrapper.find('.bg-brutal-overlay').exists()).toBe(true)
        })

        it('closes sidebar when the visible close button is clicked', async () => {
            const wrapper = mountMobileShell()
            await nextTick()
            await wrapper.find('header button').trigger('click')
            await nextTick()
            await wrapper.get('[role="dialog"] button[aria-label="Close navigation"]').trigger('click')
            expect(wrapper.get('aside').isVisible()).toBe(false)
            expect(wrapper.find('.bg-brutal-overlay').exists()).toBe(false)
        })
    })

    describe('dashboard variants unit tests', () => {
        it('returns default open classes for sidebar variants without arguments', () => {
            const classes = dashboardSidebarVariants()
            expect(classes).toContain('w-64')
            expect(classes).toContain('p-4')
            expect(classes).toContain('border-r-3')
            expect(classes).toContain('border-brutal')
            expect(classes).toContain('bg-brutal-bg')
        })

        it('returns open classes for sidebar variants with open: true', () => {
            const classes = dashboardSidebarVariants({ open: true })
            expect(classes).toContain('w-64')
            expect(classes).toContain('p-4')
            expect(classes).toContain('border-r-3')
        })

        it('returns closed classes for sidebar variants with open: false', () => {
            const classes = dashboardSidebarVariants({ open: false })
            expect(classes).toContain('w-0')
            expect(classes).toContain('p-0')
            expect(classes).toContain('overflow-hidden')
            expect(classes).toContain('border-r-0')
            expect(classes).toContain('md:w-64')
        })

        it('returns shell root layout classes', () => {
            const classes = dashboardShellVariants()
            expect(classes).toContain('flex')
            expect(classes).toContain('h-screen')
            expect(classes).toContain('bg-brutal-bg')
            expect(classes).toContain('text-brutal-fg')
        })

        it('returns header layout classes', () => {
            const classes = dashboardHeaderVariants()
            expect(classes).toContain('border-b-3')
            expect(classes).toContain('border-brutal')
            expect(classes).toContain('bg-brutal-bg')
            expect(classes).toContain('px-6')
            expect(classes).toContain('py-3')
        })

        it('returns main layout classes', () => {
            const classes = dashboardMainVariants()
            expect(classes).toContain('flex-1')
            expect(classes).toContain('overflow-y-auto')
            expect(classes).toContain('p-6')
        })
    })
})

