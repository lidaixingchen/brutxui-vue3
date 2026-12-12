import { h, nextTick, provide, readonly, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { createToast, provideToast, TOAST_KEY, type ToastItem } from '@/composables/useToast'
import Toast from './Toast.vue'
import ToastContainer from './ToastContainer.vue'

const globalProvide = { provide: { [LOCALE_INJECTION_KEY]: en } }
const TEST_TOAST_DURATION_MS: number = 5000
const TEST_ELAPSED_DURATION_MS: number = 2000
const TEST_RESUMED_DURATION_MS: number = 1000
const TEST_REMAINING_DURATION_MS: number = TEST_TOAST_DURATION_MS - TEST_ELAPSED_DURATION_MS
function holdLeave(element: Element) {
    let finish!: () => void
    const finished = new Promise<void>((resolve) => { finish = resolve })
    const animation = { finished, playState: 'running', effect: { getComputedTiming: () => ({ endTime: 1000 }) } }
    Object.defineProperty(element, 'getAnimations', {
        configurable: true,
        value: () => element.getAttribute('data-state') === 'leaving' ? [animation] : [],
    })
    return async () => {
        finish()
        await finished
        await nextTick()
        await nextTick()
    }
}

type ToastSlotProps = Parameters<NonNullable<InstanceType<typeof ToastContainer>['$slots']['default']>>[0]

it('names the stack region and gives each message its own announcement priority', () => {
    const wrapper = mount({
        setup() {
            provideToast()
            return () => h(ToastContainer, {}, {
                default: () => [
                    h(Toast, { title: 'Saved', variant: 'success', duration: 0 }),
                    h(Toast, { title: 'Save failed', variant: 'error', duration: 0 }),
                ],
            })
        },
    }, {
        global: globalProvide,
    })
    const region = wrapper.get('[role="region"]')
    expect(region.attributes('aria-label')).toBe(en.toast.container)
    expect(region.attributes('aria-live')).toBeUndefined()
    expect(region.get('.brutx-toast[role="status"]').text()).toContain('Saved')
    expect(region.get('.brutx-toast[role="alert"]').text()).toContain('Save failed')
    wrapper.unmount()
})

describe('Toast', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('renders with default variant', () => {
        const wrapper = mount(Toast, { global: globalProvide })
        expect(wrapper.classes()).toContain('border-3')
        expect(wrapper.classes()).toContain('border-brutal')
        expect(wrapper.classes()).toContain('bg-brutal-bg')
        expect(wrapper.classes()).toContain('text-brutal-fg')
        expect(wrapper.classes()).toContain('shadow-brutal-lg')
    })

    it('shows title and description', () => {
        const wrapper = mount(Toast, {
            props: {
                title: 'Test Title',
                description: 'Test Description',
            },
            global: globalProvide,
        })
        expect(wrapper.text()).toContain('Test Title')
        expect(wrapper.text()).toContain('Test Description')
    })

    it('renders count when provided with title or without title', async () => {
        const wrapperWithTitle = mount(Toast, {
            props: {
                title: 'Message',
                count: 3,
            },
            global: globalProvide,
        })
        expect(wrapperWithTitle.text()).toContain('Message (3)')

        const wrapperWithoutTitle = mount(Toast, {
            props: {
                count: 2,
            },
            global: globalProvide,
        })
        expect(wrapperWithoutTitle.text()).toContain('(2)')
    })

    it('has role="status" for default variant', () => {
        const wrapper = mount(Toast, { global: globalProvide })
        expect(wrapper.attributes('role')).toBe('status')
        expect(wrapper.attributes('aria-live')).toBe('polite')
    })

    it('has role="status" for success variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'success' },
            global: globalProvide,
        })
        expect(wrapper.attributes('role')).toBe('status')
        expect(wrapper.attributes('aria-live')).toBe('polite')
    })

    it('has role="alert" for error variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'error' },
            global: globalProvide,
        })
        expect(wrapper.attributes('role')).toBe('alert')
        expect(wrapper.attributes('aria-live')).toBe('assertive')
    })

    it('has role="alert" for warning variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'warning' },
            global: globalProvide,
        })
        expect(wrapper.attributes('role')).toBe('alert')
        expect(wrapper.attributes('aria-live')).toBe('assertive')
    })

    it('has role="status" for info variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'info' },
            global: globalProvide,
        })
        expect(wrapper.attributes('role')).toBe('status')
        expect(wrapper.attributes('aria-live')).toBe('polite')
    })

    it('is focusable for keyboard interaction', () => {
        const wrapper = mount(Toast, { global: globalProvide })
        expect(wrapper.attributes('tabindex')).toBe('0')
    })

    it('applies custom class', () => {
        const wrapper = mount(Toast, {
            props: { class: 'custom-toast' },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('custom-toast')
    })

    it('renders success variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'success' },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('bg-brutal-success')
    })

    it('renders error variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'error' },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('bg-brutal-destructive')
    })

    it('renders warning variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'warning' },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('bg-brutal-accent')
    })

    it('renders info variant', () => {
        const wrapper = mount(Toast, {
            props: { variant: 'info' },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('bg-brutal-secondary')
    })

    it('renders different variant icons', () => {
        const variants = ['success', 'error', 'warning', 'info', 'default'] as const
        for (const variant of variants) {
            const wrapper = mount(Toast, {
                props: { variant },
                global: globalProvide,
            })
            const svg = wrapper.find('svg')
            expect(svg.exists()).toBe(true)
        }
    })

    it('shows close button', () => {
        const wrapper = mount(Toast, { global: globalProvide })
        const closeButton = wrapper.find('button[aria-label="Close"]')
        expect(closeButton.exists()).toBe(true)
    })

    it('emits close event when close button clicked', async () => {
        vi.useFakeTimers()
        const wrapper = mount(Toast, { global: globalProvide })
        const closeButton = wrapper.find('button[aria-label="Close"]')
        await closeButton.trigger('click')
        await wrapper.trigger('keydown', { key: 'Escape' })
        await closeButton.trigger('click')
        expect(wrapper.emitted('close')).toHaveLength(1)
        expect(wrapper.attributes('data-state')).toBe('closed')
    })

    it('emits close event when Escape key pressed', async () => {
        vi.useFakeTimers()
        const wrapper = mount(Toast, { global: globalProvide })
        await wrapper.trigger('keydown', { key: 'Escape' })
        expect(wrapper.emitted('close')).toBeTruthy()
    })

    describe('pauseOnHover', () => {
        it('defaults to true', () => {
            const wrapper = mount(Toast, { global: globalProvide })
            expect((wrapper.props as any)('pauseOnHover')).toBe(true)
        })

        it('pauses timer on mouseenter', async () => {
            vi.useFakeTimers()
            const wrapper = mount(Toast, {
                props: { duration: 5000, pauseOnHover: true },
                global: globalProvide,
            })
            vi.advanceTimersByTime(2000)
            await wrapper.trigger('mouseenter')
            vi.advanceTimersByTime(10000)
            expect(wrapper.emitted('close')).toBeFalsy()
        })

        it('resumes timer on mouseleave with remaining time', async () => {
            vi.useFakeTimers()
            const wrapper = mount(Toast, {
                props: { duration: 5000, pauseOnHover: true },
                global: globalProvide,
            })
            vi.advanceTimersByTime(2000)
            await wrapper.trigger('mouseenter')
            vi.advanceTimersByTime(10000)
            expect(wrapper.emitted('close')).toBeFalsy()
            await wrapper.trigger('mouseleave')
            await vi.advanceTimersByTimeAsync(3000)
            expect(wrapper.emitted('close')).toBeTruthy()
        })

        it('does not pause when pauseOnHover is false', async () => {
            vi.useFakeTimers()
            const wrapper = mount(Toast, {
                props: { duration: 5000, pauseOnHover: false },
                global: globalProvide,
            })
            vi.advanceTimersByTime(2000)
            await wrapper.trigger('mouseenter')
            await vi.advanceTimersByTimeAsync(3000)
            expect(wrapper.emitted('close')).toBeTruthy()
        })

        it('syncs progress bar animation-play-state on pause', async () => {
            vi.useFakeTimers()
            const wrapper = mount(Toast, {
                props: { duration: 5000, pauseOnHover: true },
                global: globalProvide,
            })
            const progressBar = wrapper.find('.animate-nb-shrink')
            expect(progressBar.attributes('style')).toContain('animation-play-state: running')
            vi.advanceTimersByTime(1000)
            await wrapper.trigger('mouseenter')
            expect(progressBar.attributes('style')).toContain('animation-play-state: paused')
        })

        it('maintains pause when updating duration during hover and resumes on mouseleave', async () => {
            vi.useFakeTimers()
            const wrapper = mount(Toast, {
                props: { duration: 5000, pauseOnHover: true },
                global: globalProvide,
            })
            await wrapper.trigger('mouseenter')
            await wrapper.setProps({ duration: 8000 })
            vi.advanceTimersByTime(5000)
            expect(wrapper.emitted('close')).toBeFalsy()

            await wrapper.trigger('mouseleave')
            vi.advanceTimersByTime(7900)
            expect(wrapper.emitted('close')).toBeFalsy()
            await vi.advanceTimersByTimeAsync(100)
            expect(wrapper.emitted('close')).toBeTruthy()
        })

        it('resumes the remaining time when pauseOnHover turns off while hovered', async (): Promise<void> => {
            vi.useFakeTimers()
            const wrapper: ReturnType<typeof mount> = mount(Toast, {
                props: { duration: TEST_TOAST_DURATION_MS, pauseOnHover: true },
                global: globalProvide,
            })
            vi.advanceTimersByTime(TEST_ELAPSED_DURATION_MS)
            await wrapper.trigger('mouseenter')
            await wrapper.setProps({ pauseOnHover: false })

            await vi.advanceTimersByTimeAsync(TEST_REMAINING_DURATION_MS)
            expect(wrapper.emitted('close')).toBeTruthy()
        })

        it('pauses the remaining time when pauseOnHover turns on while hovered', async (): Promise<void> => {
            vi.useFakeTimers()
            const wrapper: ReturnType<typeof mount> = mount(Toast, {
                props: { duration: TEST_TOAST_DURATION_MS, pauseOnHover: false },
                global: globalProvide,
            })
            vi.advanceTimersByTime(TEST_ELAPSED_DURATION_MS)
            await wrapper.trigger('mouseenter')
            await wrapper.setProps({ pauseOnHover: true })
            vi.advanceTimersByTime(TEST_TOAST_DURATION_MS)
            expect(wrapper.emitted('close')).toBeFalsy()

            await wrapper.trigger('mouseleave')
            await vi.advanceTimersByTimeAsync(TEST_REMAINING_DURATION_MS)
            expect(wrapper.emitted('close')).toBeTruthy()
        })

        it('keeps zero duration persistent while pauseOnHover changes', async (): Promise<void> => {
            vi.useFakeTimers()
            const wrapper: ReturnType<typeof mount> = mount(Toast, {
                props: { duration: 0, pauseOnHover: true },
                global: globalProvide,
            })
            await wrapper.trigger('mouseenter')
            await wrapper.setProps({ pauseOnHover: false })
            await wrapper.setProps({ pauseOnHover: true })
            vi.advanceTimersByTime(TEST_TOAST_DURATION_MS)
            expect(wrapper.emitted('close')).toBeFalsy()

            await wrapper.setProps({ duration: TEST_RESUMED_DURATION_MS })
            vi.advanceTimersByTime(TEST_TOAST_DURATION_MS)
            expect(wrapper.emitted('close')).toBeFalsy()
            await wrapper.trigger('mouseleave')
            await vi.advanceTimersByTimeAsync(TEST_RESUMED_DURATION_MS)
            expect(wrapper.emitted('close')).toBeTruthy()
        })
    })

    it('renders size variants with responsive constraints', () => {
        const wrapper = mount(Toast, {
            props: { size: 'sm' },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('w-72')
        expect(wrapper.classes()).toContain('max-w-[calc(100vw-2rem)]')
    })

    it('renders slot content', () => {
        const wrapper = mount(Toast, {
            slots: { default: '<div class="slot-content">Custom</div>' },
            global: globalProvide,
        })
        expect(wrapper.find('.slot-content').exists()).toBe(true)
    })
})

describe('ToastContainer', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('renders with default props', () => {
        const wrapper = mount(ToastContainer)
        expect(wrapper.classes()).toContain('fixed')
        expect(wrapper.classes()).toContain('z-toast')
        expect(wrapper.classes()).toContain('flex')
        expect(wrapper.classes()).toContain('flex-col')
    })

    it('applies custom class', () => {
        const wrapper = mount(ToastContainer, {
            props: { class: 'custom-container' },
        })
        expect(wrapper.classes()).toContain('custom-container')
    })

    it('supports position top-right', () => {
        const wrapper = mount(ToastContainer, {
            props: { position: 'top-right' },
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(['top-2', 'md:top-4', 'right-2', 'md:right-4']))
        expect(wrapper.classes()).toContain('items-end')
    })

    it('supports position top-left', () => {
        const wrapper = mount(ToastContainer, {
            props: { position: 'top-left' },
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(['top-2', 'md:top-4', 'left-2', 'md:left-4']))
        expect(wrapper.classes()).toContain('items-start')
    })

    it('supports position bottom-right', () => {
        const wrapper = mount(ToastContainer, {
            props: { position: 'bottom-right' },
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(['bottom-2', 'md:bottom-4', 'right-2', 'md:right-4']))
        expect(wrapper.classes()).toContain('items-end')
    })

    it('supports position bottom-left', () => {
        const wrapper = mount(ToastContainer, {
            props: { position: 'bottom-left' },
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(['bottom-2', 'md:bottom-4', 'left-2', 'md:left-4']))
        expect(wrapper.classes()).toContain('items-start')
    })

    it('supports position top-center', () => {
        const wrapper = mount(ToastContainer, {
            props: { position: 'top-center' },
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(['top-2', 'md:top-4']))
        expect(wrapper.classes()).toContain('items-center')
    })

    it('supports position bottom-center', () => {
        const wrapper = mount(ToastContainer, {
            props: { position: 'bottom-center' },
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(['bottom-2', 'md:bottom-4']))
        expect(wrapper.classes()).toContain('items-center')
    })

    it('supports custom object position with anchors', () => {
        const wrapperTopLeft = mount(ToastContainer, {
            props: { position: { x: 20, y: 30, anchor: 'top-left' } },
        })
        expect(wrapperTopLeft.attributes('style')).toContain('left: 20px')
        expect(wrapperTopLeft.attributes('style')).toContain('top: 30px')

        const wrapperBottomRight = mount(ToastContainer, {
            props: { position: { x: 15, y: 25, anchor: 'bottom-right' } },
        })
        expect(wrapperBottomRight.attributes('style')).toContain('right: 15px')
        expect(wrapperBottomRight.attributes('style')).toContain('bottom: 25px')
    })

    it('renders slot content', () => {
        const wrapper = mount(ToastContainer, {
            slots: { default: '<div class="toast-item">Toast</div>' },
        })
        expect(wrapper.find('.toast-item').exists()).toBe(true)
    })

    it('auto-renders Toast list from useToast when no slot provided', async () => {
        let toastStore: any = null

        const wrapper = mount({
            components: { ToastContainer },
            setup() {
                toastStore = provideToast()
                return {}
            },
            template: `<ToastContainer />`,
        }, {
            global: {
                provide: {
                    [LOCALE_INJECTION_KEY]: en
                }
            }
        })

        expect(wrapper.findAllComponents(Toast).length).toBe(0)

        toastStore.addToast({ title: 'Auto rendered', variant: 'success' })
        await nextTick()
        expect(wrapper.findAllComponents(Toast).length).toBe(1)
        expect(wrapper.text()).toContain('Auto rendered')

        const toastComponent = wrapper.findComponent(Toast)
        await toastComponent.vm.$emit('close')
        await nextTick()
        expect(wrapper.findAllComponents(Toast).length).toBe(0)
    })

    it.each(['default', 'custom', 'mixed'] as const)('restarts the grouped lifecycle in %s containers after a close begins', async (mode) => {
        vi.useFakeTimers()
        let toastStore: ReturnType<typeof provideToast> | undefined

        const wrapper = mount({
            components: { ToastContainer, Toast },
            setup() {
                toastStore = provideToast({ grouping: true })
                return { mode }
            },
            template: `
                <div>
                    <ToastContainer v-if="mode !== 'custom'" />
                    <ToastContainer v-if="mode !== 'default'" v-slot="{ toasts }" class="custom-toast-container">
                        <section v-for="{ toast, key, revision, close } in toasts" :key="key">
                            <Toast
                                :title="toast.title"
                                :duration="toast.duration"
                                :count="toast.count"
                                :presentation-revision="revision"
                                @close="close"
                            />
                        </section>
                    </ToastContainer>
                </div>
            `,
        }, { global: globalProvide })

        const notification = {
            title: 'Repeated notification',
            duration: TEST_TOAST_DURATION_MS,
        }
        const firstId = toastStore!.addToast(notification)
        await nextTick()
        const renderedCount = mode === 'mixed' ? 2 : 1
        expect(wrapper.findAllComponents(Toast)).toHaveLength(renderedCount)

        const closingButton = mode === 'default' ? 'button[aria-label="Close"]' : '.custom-toast-container button[aria-label="Close"]'
        const closingToast = wrapper.get(closingButton).element.closest('.brutx-toast')!
        const finishFirstLeave = holdLeave(closingToast)
        await wrapper.get(closingButton).trigger('click')
        expect(closingToast.getAttribute('data-state')).toBe('leaving')

        const groupedId = toastStore!.addToast(notification)
        await nextTick()

        expect(groupedId).toBe(firstId)
        expect(toastStore!.toasts.value).toHaveLength(1)
        expect(toastStore!.toasts.value[0].count).toBe(2)
        expect(wrapper.findAllComponents(Toast)).toHaveLength(renderedCount)

        await finishFirstLeave()
        await vi.advanceTimersByTimeAsync(TEST_ELAPSED_DURATION_MS)
        expect(toastStore!.toasts.value).toHaveLength(1)
        expect(closingToast.getAttribute('data-state')).toBe('visible')

        const finishRenewedLeave = holdLeave(closingToast)
        await vi.advanceTimersByTimeAsync(TEST_REMAINING_DURATION_MS)
        await finishRenewedLeave()
        expect(toastStore!.toasts.value).toHaveLength(0)
        expect(wrapper.findAllComponents(Toast)).toHaveLength(0)
        wrapper.unmount()
    })

    it('ignores a scoped close from a previous presentation of the same queue item', async () => {
        vi.useFakeTimers()
        let store!: ReturnType<typeof provideToast>
        let displayed: ToastSlotProps['toasts'] = []
        const wrapper = mount({
            setup() {
                store = provideToast({ grouping: true })
                return () => h(ToastContainer, null, {
                    default: (scope: { toasts: typeof displayed }) => {
                        displayed = scope.toasts
                        return displayed.map(({ toast, key, close }) => h(Toast, {
                            key,
                            title: toast.title,
                            duration: toast.duration,
                            onClose: close,
                        }))
                    },
                })
            },
        }, { global: globalProvide })

        const item = { title: 'Repeated notification', duration: TEST_TOAST_DURATION_MS }
        const id = store.addToast(item)
        await nextTick()
        const original = displayed[0]

        expect(store.addToast(item)).toBe(id)
        original.close()
        await nextTick()

        expect(displayed[0].key).toBe(original.key)
        expect(displayed[0].close).not.toBe(original.close)
        expect(displayed[0].toast).toMatchObject({ id, count: 2 })
        displayed[0].close()
        await nextTick()
        expect(displayed).toHaveLength(0)
        wrapper.unmount()
    })

    it('shares count-based presentation changes across containers using a custom TOAST_KEY queue', async () => {
        vi.useFakeTimers()
        const id = 'custom-provider-toast'
        const queue = ref<ToastItem[]>([{ id, title: 'External notification', duration: TEST_TOAST_DURATION_MS, count: 1 }])
        const removeToast = vi.fn((id: string) => { queue.value = queue.value.filter((toast) => toast.id !== id) })
        const scopedEntries = new Map<string, ToastSlotProps['toasts'][number]>()
        const wrapper = mount({
            setup() {
                provide(TOAST_KEY, { ...createToast(), toasts: readonly(queue), removeToast })
                const scoped = (className: string) => h(ToastContainer, { class: className }, {
                    default: ({ toasts }: ToastSlotProps) => toasts.map((entry) => {
                        scopedEntries.set(className, entry)
                        return h(Toast, {
                            key: entry.key,
                            title: entry.toast.title,
                            duration: entry.toast.duration,
                            count: entry.toast.count,
                            presentationRevision: entry.revision,
                            onClose: entry.close,
                        })
                    }),
                })
                return () => h('div', [
                    h(ToastContainer, { class: 'stock' }),
                    scoped('scoped-first'),
                    scoped('scoped-second'),
                ])
            },
        }, { global: globalProvide })

        const initial = scopedEntries.get('scoped-first')!
        const firstToast = wrapper.get('.scoped-first .brutx-toast')
        const leaving = () => wrapper.findAll('[data-state="leaving"]')
        const closeFirst = () => firstToast.get('button[aria-label="Close"]').trigger('click')
        const finishInitialLeave = holdLeave(firstToast.element)
        await closeFirst()
        expect(leaving()).toHaveLength(1)

        queue.value[0].count = 2
        initial.close()
        await nextTick()
        const updated = scopedEntries.get('scoped-first')!
        expect(updated.key).toBe(initial.key)
        expect(updated.key).toBe(scopedEntries.get('scoped-second')!.key)
        expect(removeToast).not.toHaveBeenCalled()
        expect(leaving()).toHaveLength(0)

        vi.advanceTimersByTime(TEST_REMAINING_DURATION_MS)
        await nextTick()
        expect(leaving()).toHaveLength(0)
        for (const toast of wrapper.findAllComponents(Toast)) expect(toast.text()).toContain('(2)')

        await finishInitialLeave()
        const finishUpdatedLeave = holdLeave(firstToast.element)
        await closeFirst()
        queue.value[0].count = 3
        queue.value[0].count = 2
        updated.close()
        await nextTick()
        const renewed = scopedEntries.get('scoped-first')!
        expect(renewed.key).toBe(updated.key)
        expect(renewed.key).toBe(scopedEntries.get('scoped-second')!.key)
        expect(removeToast).not.toHaveBeenCalled()
        expect(leaving()).toHaveLength(0)

        await finishUpdatedLeave()
        const finishRenewedLeave = holdLeave(firstToast.element)
        await closeFirst()
        queue.value[0].count = 1
        await nextTick()
        expect(scopedEntries.get('scoped-first')!.key).toBe(renewed.key)
        expect(scopedEntries.get('scoped-first')!.close).toBe(renewed.close)
        queue.value = [{ ...queue.value[0] }]
        await nextTick()
        expect(scopedEntries.get('scoped-second')!.key).toBe(renewed.key)
        expect(leaving()).toHaveLength(1)
        await finishRenewedLeave()
        expect(removeToast).toHaveBeenCalledExactlyOnceWith(id)
        expect(wrapper.findAllComponents(Toast)).toHaveLength(0)
        wrapper.unmount()
    })

    it('cancels the countdown and motion observer when a container unmounts during leave', async () => {
        vi.useFakeTimers()
        let store!: ReturnType<typeof provideToast>
        const visible = ref(true)
        const wrapper = mount({
            components: { ToastContainer },
            setup() {
                store = provideToast()
                return { visible }
            },
            template: '<ToastContainer v-if="visible" />',
        }, { global: globalProvide })

        const closingId = store.addToast({ title: 'Pending close', duration: TEST_TOAST_DURATION_MS })
        const activeId = store.addToast({ title: 'Pending timeout', duration: TEST_TOAST_DURATION_MS })
        await nextTick()
        const finish = holdLeave(wrapper.getComponent(Toast).element)
        await wrapper.get('button[aria-label="Close"]').trigger('click')
        expect(vi.getTimerCount()).toBeGreaterThan(0)
        visible.value = false
        await nextTick()
        expect(vi.getTimerCount()).toBe(0)
        await finish()
        await vi.advanceTimersByTimeAsync(TEST_TOAST_DURATION_MS)

        expect(store.toasts.value.map((toast) => toast.id)).toEqual([closingId, activeId])
        store.removeToast(closingId)
        expect(store.toasts.value.map((toast) => toast.id)).toEqual([activeId])
        wrapper.unmount()
    })

    it('finishes a manual close when a grouped operation settles during the leave animation', async () => {
        vi.useFakeTimers()
        let toastStore: ReturnType<typeof provideToast> | undefined
        const wrapper = mount({
            components: { ToastContainer },
            setup() {
                toastStore = provideToast({ grouping: true })
                return {}
            },
            template: '<ToastContainer />',
        }, { global: globalProvide })

        let finishFirst!: () => void
        let finishSecond!: () => void
        const options = { loading: 'Loading', success: 'Done', error: 'Failed' }
        const first = toastStore!.promise(new Promise<void>((resolve) => { finishFirst = resolve }), options)
        const second = toastStore!.promise(new Promise<void>((resolve) => { finishSecond = resolve }), options)
        await nextTick()

        const loading = wrapper.getComponent(Toast)
        expect(loading.text()).toContain('Loading (2)')
        const finishLeave = holdLeave(loading.element)
        await loading.get('button[aria-label="Close"]').trigger('click')
        expect(loading.attributes('data-state')).toBe('leaving')

        finishFirst()
        await first
        expect(wrapper.getComponent(Toast).element).toBe(loading.element)
        expect(loading.attributes('data-state')).toBe('leaving')
        expect(loading.text()).toContain('Loading')
        expect(loading.text()).not.toContain('(2)')

        await finishLeave()
        expect(wrapper.findAllComponents(Toast)).toHaveLength(1)
        expect(wrapper.text()).not.toContain('Loading')
        expect(wrapper.text()).toContain('Done')

        finishSecond()
        await second
        expect(wrapper.text()).toContain('Done (2)')
        wrapper.unmount()
    })

    it('respects maxVisible by removing the oldest toast when limit exceeded', async () => {
        let toastStore: any = null

        const wrapper = mount({
            components: { ToastContainer, Toast },
            setup() {
                toastStore = provideToast()
            },
            template: `
                <ToastContainer v-slot="{ toasts }" :stack="{ maxVisible: 3 }">
                    <Toast
                        v-for="{ toast, key, close } in toasts"
                        :key="key"
                        :title="toast.title"
                        @close="close"
                    />
                </ToastContainer>
            `
        }, {
            global: {
                provide: {
                    [LOCALE_INJECTION_KEY]: en
                }
            }
        })

        const id1 = toastStore.addToast({ title: 'Toast 1' })
        const id2 = toastStore.addToast({ title: 'Toast 2' })
        toastStore.addToast({ title: 'Toast 3' })

        await nextTick()
        expect(toastStore.toasts.value.length).toBe(3)

        toastStore.addToast({ title: 'Toast 4' })
        await nextTick()

        expect(toastStore.toasts.value.length).toBe(3)
        expect(toastStore.toasts.value.find((t: any) => t.id === id1)).toBeUndefined()
        expect(toastStore.toasts.value[0].id).toBe(id2)

        expect(wrapper.findAllComponents(Toast).length).toBe(3)
    })

    it('clamps non-positive or fractional maxVisible values to at least 1', async () => {
        let toastStore: any = null

        mount({
            components: { ToastContainer, Toast },
            setup() {
                toastStore = provideToast()
            },
            template: `
                <ToastContainer v-slot="{ toasts }" :stack="{ maxVisible: 0 }">
                    <Toast
                        v-for="{ toast, key, close } in toasts"
                        :key="key"
                        :title="toast.title"
                        @close="close"
                    />
                </ToastContainer>
            `
        }, {
            global: {
                provide: {
                    [LOCALE_INJECTION_KEY]: en
                }
            }
        })

        toastStore.addToast({ title: 'Toast 1' })
        toastStore.addToast({ title: 'Toast 2' })
        await nextTick()

        // 0 被钳制为 1，因此只保留最新的 1 条
        expect(toastStore.toasts.value.length).toBe(1)
        expect(toastStore.toasts.value[0].title).toBe('Toast 2')
    })
})
