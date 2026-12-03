import { expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { provideToast } from '@/composables/useToast'
import { mount } from '@/test/browser-mount'
import Toast from './Toast.vue'
import ToastContainer from './ToastContainer.vue'

it('cancels a wrapped toast exit on grouping and keeps keyboard focus', async () => {
    let store!: ReturnType<typeof provideToast>
    const wrapper = mount({
        setup() {
            store = provideToast({ grouping: true })
            return () => h(ToastContainer, null, {
                default: ({ toasts }: Parameters<NonNullable<InstanceType<typeof ToastContainer>['$slots']['default']>>[0]) =>
                    toasts.map(({ toast, key, revision, close }) => h('section', { key }, [h(Toast, {
                        title: toast.title,
                        duration: toast.duration,
                        count: toast.count,
                        presentationRevision: revision,
                        style: { '--brutal-toast-exit-duration': '2s' },
                        onClose: close,
                    })])),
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

        const notification = wrapper.element.querySelector<HTMLElement>('[role="status"]')!
        await Promise.all(notification.getAnimations().map((motion) => motion.finished))
        await userEvent.keyboard('{Enter}')
        expect(notification.dataset.state).toBe('leaving')
        const interruptedExit = notification.getAnimations()
        expect(interruptedExit.length).toBeGreaterThan(0)
        const interruptedCompletion = Promise.allSettled(interruptedExit.map((motion) => motion.finished))

        store.addToast(toast)
        await nextTick()
        await interruptedCompletion
        expect(notification.dataset.state).toBe('visible')
        expect(wrapper.element.textContent).toContain('Repeated notification (2)')
        expect(wrapper.element.querySelector('button')).toBe(close)
        expect(document.activeElement).toBe(close)

        await userEvent.keyboard('{Enter}')
        const renewedExit = notification.getAnimations()
        expect(renewedExit.length).toBeGreaterThan(0)
        for (const motion of renewedExit) motion.finish()
        await expect.poll(() => store.toasts.value.length).toBe(0)
    } finally {
        wrapper.unmount()
    }
})


it('reverses the entrance from its current frame and settles the exit once', async () => {
    const onClose = vi.fn()
    const wrapper = mount(Toast, {
        props: { duration: 0, onClose, style: { '--brutal-toast-enter-duration': '2s', '--brutal-toast-exit-duration': '2s' } },
    })
    try {
        const root = wrapper.element as HTMLElement
        const entrance = root.getAnimations()
        expect(entrance.length).toBeGreaterThan(0)
        for (const motion of entrance) {
            motion.pause()
            motion.currentTime = Number(motion.effect!.getComputedTiming().endTime) / 2
        }
        const opacity = Number(getComputedStyle(root).opacity)
        expect(opacity).toBeGreaterThan(0)
        expect(opacity).toBeLessThan(1)

        root.querySelector('button')!.click()
        await nextTick()
        expect(root.dataset.state).toBe('leaving')
        expect(Number(getComputedStyle(root).opacity)).toBeCloseTo(opacity, 1)
        expect(onClose).not.toHaveBeenCalled()

        root.querySelector('button')!.click()
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        const exit = root.getAnimations()
        expect(exit.length).toBeGreaterThan(0)
        for (const motion of exit) motion.finish()

        await expect.poll(() => onClose.mock.calls.length).toBe(1)
        expect(getComputedStyle(root).display).toBe('none')
    } finally {
        wrapper.unmount()
    }
})
