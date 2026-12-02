import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { provideToast } from '@/composables/useToast'
import { mount } from '@/test/browser-mount'
import Toast from './Toast.vue'
import ToastContainer from './ToastContainer.vue'

it('keeps the keyboard-focused close button in a grouped slotted toast', async () => {
    let store!: ReturnType<typeof provideToast>
    const wrapper = mount({
        setup() {
            store = provideToast({ grouping: true })
            return () => h(ToastContainer, null, {
                default: ({ toasts }: Parameters<NonNullable<InstanceType<typeof ToastContainer>['$slots']['default']>>[0]) =>
                    toasts.map(({ toast, key, close }) => h(Toast, {
                        key,
                        title: toast.title,
                        duration: toast.duration,
                        count: toast.count,
                        onClose: close,
                    })),
            })
        },
    })

    try {
        const toast = { title: 'Repeated notification', duration: 0 }
        store.addToast(toast)
        await nextTick()
        wrapper.element.querySelector<HTMLElement>('[role="status"]')!.focus()
        await userEvent.tab()
        const close = wrapper.element.querySelector('button')
        expect(document.activeElement).toBe(close)

        store.addToast(toast)
        await nextTick()
        expect(wrapper.element.textContent).toContain('Repeated notification (2)')
        expect(wrapper.element.querySelector('button')).toBe(close)
        expect(document.activeElement).toBe(close)

        await userEvent.keyboard('{Enter}')
        await expect.poll(() => store.toasts.value.length).toBe(0)
    } finally {
        wrapper.unmount()
    }
})
