import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick, defineComponent, createApp, h, onMounted, ref } from 'vue'
import { useMessageBox } from './useMessageBox'
import { LOCALE_INJECTION_KEY, provideLocale } from './useLocale'
import { en } from '@/locales/en'
import { showMessageBox, type MessageBoxInstance } from '@/components/message-box/functional'
import { destroyAllOverlays } from '@/lib/render-imperative'
import { setGlobalApp } from '@/lib/app-context'
import * as envModule from '@/lib/env'

describe('useMessageBox Composable', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        document.body.innerHTML = ''
    })

    afterEach(() => {
        destroyAllOverlays()
        vi.restoreAllMocks()
        vi.useRealTimers()
        document.body.innerHTML = ''
    })

    it('returns full symmetrical set of helper methods', () => {
        const messageBox = useMessageBox()
        expect(typeof messageBox.show).toBe('function')
        expect(typeof messageBox.confirm).toBe('function')
        expect(typeof messageBox.alert).toBe('function')
        expect(typeof messageBox.prompt).toBe('function')
    })

    it('handles confirm method execution and resolves boolean result', async () => {
        const { confirm } = useMessageBox()
        const confirmPromise = confirm('确定要执行操作吗？')

        await nextTick()
        expect(document.body.textContent).toContain('确定要执行操作吗？')

        const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
        )
        expect(confirmBtn).toBeDefined()
        confirmBtn!.click()

        const isConfirmed = await confirmPromise
        expect(isConfirmed).toBe(true)
    })

    it('handles alert method execution', async () => {
        const { alert } = useMessageBox()
        const alertPromise = alert('操作完成通知')

        await nextTick()
        expect(document.body.textContent).toContain('操作完成通知')

        const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
        )
        expect(confirmBtn).toBeDefined()
        confirmBtn!.click()

        await expect(alertPromise).resolves.toBeUndefined()
    })

    it('handles prompt method with input collection', async () => {
        const { prompt } = useMessageBox()
        const promptPromise = prompt('请输入新名称', {
            inputValue: 'Default Name',
        })

        await nextTick()
        const input = document.body.querySelector('input')
        expect(input).not.toBeNull()
        expect(input!.value).toBe('Default Name')

        const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
        )
        confirmBtn!.click()

        const result = await promptPromise
        expect(result).toEqual({ action: 'confirm', value: 'Default Name' })
    })

    it('keeps contextual and setup-captured message boxes in their own reactive locale scopes', async () => {
        const localeFor = (confirm: string) => ({ ...en, messageBox: { ...en.messageBox, confirm } })
        const firstLocale = ref(localeFor('First scope'))
        const secondLocale = ref(localeFor('Second scope'))
        const createScope = (locale: typeof firstLocale, content: ReturnType<typeof defineComponent>) =>
            defineComponent({
                setup() {
                    provideLocale(locale)
                    return () => h(content)
                },
            })
        const createBody = () => document.body.appendChild(document.createElement('div'))
        const messageBoxOptions = { title: 'Confirm choice', message: 'Confirm the action', transitionDuration: 0 }
        let first!: ReturnType<typeof useMessageBox>
        let second!: MessageBoxInstance
        const First = defineComponent({
            setup() {
                first = useMessageBox()
                return () => null
            },
        })
        const Second = defineComponent({
            setup() {
                onMounted(() => {
                    second = showMessageBox(messageBoxOptions)
                })
                return () => null
            },
        })
        const FirstScope = createScope(firstLocale, First)
        const SecondScope = createScope(secondLocale, Second)
        const app = createApp({ render: () => h('div', [h(FirstScope), h(SecondScope)]) })
        app.provide(LOCALE_INJECTION_KEY, localeFor('App fallback'))
        setGlobalApp(app)
        app.mount(createBody())

        const firstInstance = first.show(messageBoxOptions)
        const labels = () => Array.from(document.body.querySelectorAll('[role="dialog"] button'), button =>
            button.textContent?.trim(),
        )
        await nextTick()
        expect(labels()).toContain('First scope')
        expect(labels()).toContain('Second scope')
        expect(labels()).not.toContain('App fallback')

        firstLocale.value = localeFor('Updated first scope')
        await nextTick()
        expect(labels()).toContain('Updated first scope')
        expect(labels()).toContain('Second scope')
        expect(labels()).not.toContain('First scope')

        firstInstance.destroy()
        second.destroy()
        const external = showMessageBox(messageBoxOptions)
        await nextTick()
        expect(labels()).toContain('App fallback')
        external.destroy()

        const explicitApp = createApp({ render: () => null })
        explicitApp.provide(LOCALE_INJECTION_KEY, localeFor('Explicit context'))
        const result = first.confirm(messageBoxOptions, { appContext: explicitApp._context })
        await nextTick()
        expect(labels()).toContain('Explicit context')
        expect(labels()).not.toContain('Updated first scope')
        const confirm = Array.from(document.querySelectorAll('button')).find(button =>
            button.textContent?.trim() === 'Explicit context',
        )
        confirm?.click()
        await expect(result).resolves.toBe(true)
        app.unmount()
    })

    it('gracefully handles non-client SSR environments', async () => {
        vi.spyOn(envModule, 'canUseDocumentBody').mockReturnValue(false)

        const { show, confirm, alert, prompt } = useMessageBox()
        await expect(show().promise).resolves.toEqual({ action: 'cancel' })

        const confirmed = await confirm('SSR Test')
        expect(confirmed).toBe(false)

        const promptRes = await prompt('SSR Prompt')
        expect(promptRes).toEqual({ action: 'cancel' })

        await expect(alert('SSR Alert')).resolves.toBeUndefined()
    })
})
