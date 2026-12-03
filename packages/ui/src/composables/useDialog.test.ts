import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick, defineComponent, createApp, h, ref } from 'vue'
import { useDialog } from './useDialog'
import { provideLocale } from './useLocale'
import { en } from '@/locales/en'
import { destroyAllOverlays } from '@/lib/render-imperative'

describe('useDialog Composable', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        document.body.innerHTML = ''
    })

    afterEach(async () => {
        destroyAllOverlays()
        await nextTick()
        vi.restoreAllMocks()
        vi.useRealTimers()
        document.body.innerHTML = ''
    })

    it('manages open/close lifecycle and updates readonly isOpen ref', async () => {
        const { show, close, isOpen } = useDialog()

        expect(isOpen.value).toBe(false)

        show({
            title: 'Composable Dialog',
            content: 'Testing composable integration',
        })

        await nextTick()
        expect(isOpen.value).toBe(true)
        expect(document.body.textContent).toContain('Composable Dialog')

        close()
        await nextTick()
        expect(isOpen.value).toBe(false)

        vi.advanceTimersByTime(300)
        await nextTick()

        expect(document.body.querySelector('.brutx-dialog')).toBeNull()
    })

    it('automatically closes previous dialog instance when opening a new one', async () => {
        const { show, isOpen } = useDialog()

        show({ title: 'First Dialog' })
        await nextTick()
        expect(document.body.textContent).toContain('First Dialog')
        expect(isOpen.value).toBe(true)

        show({ title: 'Second Dialog' })
        await nextTick()
        expect(document.body.textContent).toContain('Second Dialog')
        expect(isOpen.value).toBe(true)
    })

    it('resolves structured DialogResult promise upon close', async () => {
        const { show } = useDialog()
        const instance = show<{ ok: boolean }>({ title: 'Result Dialog' })

        await nextTick()
        instance.close({ action: 'confirm', data: { ok: true } })
        vi.advanceTimersByTime(300)

        const outcome = await instance.promise
        expect(outcome).toEqual({ action: 'confirm', data: { ok: true } })
    })

    it('inherits the setup locale fallback and closes when the owning component unmounts', async () => {
        const locale = { ...en }
        Reflect.deleteProperty(locale, 'dialog')
        const fallbackLocale = ref({ dialog: { ...en.dialog, close: 'Close from local fallback' } })
        const showConsumer = ref(true)
        let dialog!: ReturnType<typeof useDialog>
        const Consumer = defineComponent({
            setup() {
                dialog = useDialog()
                return () => null
            },
        })
        const ProviderParent = defineComponent({
            setup() {
                provideLocale({ locale, fallbackLocale })
                return () => showConsumer.value ? h(Consumer) : null
            },
        })

        const app = createApp(ProviderParent)
        const root = document.createElement('div')
        app.mount(root)

        const instance = dialog.show({
            title: 'Context Dialog',
            description: 'Dialog locale fallback',
            transitionDuration: 0,
        })
        await nextTick()
        expect(document.body.textContent).toContain('Close from local fallback')
        fallbackLocale.value = { dialog: { ...en.dialog, close: 'Updated fallback' } }
        await nextTick()
        expect(document.body.textContent).toContain('Updated fallback')

        showConsumer.value = false
        await nextTick()
        await expect(instance.promise).resolves.toEqual({ action: 'close' })
        expect(document.body.textContent).not.toContain('Context Dialog')
        app.unmount()
    })
})
