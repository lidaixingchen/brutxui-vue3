import { renderToString } from '@vue/server-renderer'
import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Marquee from './Marquee.vue'

function createMediaQueryList(matches: boolean): MediaQueryList {
    return {
        matches,
        media: '(prefers-reduced-motion: reduce)',
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
    }
}

describe('Marquee SSR hydration', () => {
    let host: HTMLDivElement | null = null

    afterEach(() => {
        host?.remove()
        host = null
        vi.restoreAllMocks()
    })

    it('keeps form ownership and IDs in the original track before and after hydration', async () => {
        const label = ref('Email')
        const Root = defineComponent({
            setup() {
                return () => h('div', [
                    h('input', { id: 'standalone-plan', name: 'plan', type: 'radio', checked: true }),
                    h('form', { id: 'external-form' }),
                    h('form', { id: 'marquee-form' }, h(Marquee, null, {
                        default: () => h('div', [
                            h('label', { for: 'marquee-email' }, label.value),
                            h('input', { id: 'marquee-email', name: 'email', value: 'hello@example.com' }),
                            h('input', { name: 'external', form: 'external-form', value: 'external field' }),
                            h('input', { name: 'plan', type: 'radio', checked: true, value: 'standard' }),
                            h('input', { required: true }),
                            h('select', { name: 'size' }, [
                                h('option', { value: 'small' }, 'Small'),
                                h('option', { value: 'large' }, 'Large'),
                            ]),
                        ]),
                    })),
                ])
            },
        })
        host = document.createElement('div')
        host.innerHTML = await renderToString(createSSRApp(Root))
        document.body.appendChild(host)

        const getForm = (id: string) => host!.querySelector<HTMLFormElement>(`#${id}`)!
        const form = getForm('marquee-form')
        const externalForm = getForm('external-form')
        const expectOriginalFields = () => {
            expect(host!.querySelectorAll('#marquee-email')).toHaveLength(1)
            expect(form.elements).toHaveLength(4)
            expect(externalForm.elements).toHaveLength(1)
            expect(new FormData(form).getAll('email')).toEqual(['hello@example.com'])
            expect(new FormData(form).getAll('plan')).toEqual(['standard'])
            expect(host!.querySelector<HTMLInputElement>('#standalone-plan')?.checked).toBe(true)
            expect(new FormData(externalForm).getAll('external')).toEqual(['external field'])
        }
        expectOriginalFields()

        const app = createSSRApp(Root)
        app.mount(host)
        try {
            await nextTick()
            const cloneTrack = host.querySelector<HTMLElement>('[inert]')!
            expect(cloneTrack.querySelectorAll('input')).toHaveLength(4)
            expect(cloneTrack.querySelectorAll('[name]')).toHaveLength(0)
            expect(cloneTrack.querySelector<HTMLInputElement>('input[type="radio"]')?.checked).toBe(true)
            expectOriginalFields()

            const originalSelect = form.querySelector('select')!
            originalSelect.value = 'large'
            originalSelect.dispatchEvent(new Event('change', { bubbles: true }))
            expect(cloneTrack.querySelector('select')?.value).toBe('large')
            expect(new FormData(form).getAll('size')).toEqual(['large'])

            const originalRequired = form.querySelector<HTMLInputElement>('input[required]')!
            expect(form.checkValidity()).toBe(false)
            originalRequired.value = 'done'
            originalRequired.dispatchEvent(new Event('input', { bubbles: true }))
            expect(form.checkValidity()).toBe(true)
            expect(cloneTrack.querySelector<HTMLInputElement>('input[required]')?.value).toBe('done')

            label.value = 'Contact email'
            await expect.poll(() => cloneTrack.querySelector('label')?.textContent).toBe('Contact email')
        } finally {
            app.unmount()
        }
    })

    it('keeps both tracks stable when reduced motion is enabled in the browser', async () => {
        const matchMedia = vi.spyOn(window, 'matchMedia')
            .mockReturnValue(createMediaQueryList(false))
        const Root = defineComponent({
            setup() {
                return () => h(Marquee, null, { default: () => h('span', 'Hydrated content') })
            },
        })
        const serverHtml = await renderToString(createSSRApp(Root))
        expect(serverHtml.match(/animate-marquee/g)).toHaveLength(2)

        host = document.createElement('div')
        host.innerHTML = serverHtml
        document.body.appendChild(host)
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
        const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        matchMedia.mockReturnValue(createMediaQueryList(true))

        const app = createSSRApp(Root)
        app.mount(host)
        await nextTick()

        expect(consoleError).not.toHaveBeenCalled()
        expect(consoleWarn).not.toHaveBeenCalled()
        const tracks = host.querySelectorAll<HTMLElement>('[class*="animate-marquee"]')
        expect(tracks).toHaveLength(2)
        expect(tracks[0].classList.contains('motion-reduce:animate-none!')).toBe(true)
        expect(tracks[1].classList.contains('motion-reduce:hidden')).toBe(true)
        expect(host.querySelectorAll('[aria-hidden="true"][inert]')).toHaveLength(1)
        app.unmount()
    })
})
