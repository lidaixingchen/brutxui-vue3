import { describe, it, expect, expectTypeOf, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, nextTick, watch } from 'vue'
import {
    mountOverlay,
    destroyAllOverlays,
    type MountOverlayOptions,
} from './render-imperative'
import {
    DEFAULT_OVERLAY_Z_INDEX,
    OVERLAY_Z_INDEX_STEP,
} from './defaults'
import * as envModule from './env'

// 测试用伪组件
const SimpleModal = defineComponent({
    name: 'SimpleModal',
    props: {
        open: { type: Boolean, default: true },
        zIndex: { type: Number, default: 1000 },
        title: { type: String, default: 'Test Modal' },
    },
    setup(props) {
        return () =>
            h(
                'div',
                {
                    class: 'simple-modal',
                    'data-open': String(props.open),
                    style: { zIndex: props.zIndex },
                },
                props.title
            )
    },
})

describe('Imperative Overlay Host Controller (mountOverlay)', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        destroyAllOverlays()
        document.body.innerHTML = ''
    })

    afterEach(() => {
        destroyAllOverlays()
        vi.restoreAllMocks()
        vi.useRealTimers()
        document.body.innerHTML = ''
    })

    it('should mount component into document.body and render content', async () => {
        const handle = mountOverlay(SimpleModal, { title: 'Hello BrutxUI' })

        expect(document.body.querySelector('.simple-modal')).not.toBeNull()
        expect(document.body.textContent).toContain('Hello BrutxUI')

        handle.destroy()
        expect(document.body.querySelector('.simple-modal')).toBeNull()
    })

    it('should perform Two-Phase Controlled Closing (phase A: open=false, phase B: DOM GC)', async () => {
        const onClose = vi.fn()
        const onDestroy = vi.fn()
        const transitionDuration = 300

        const handle = mountOverlay(
            SimpleModal,
            { title: 'Transition Test' },
            {
                transitionDuration,
                onClose,
                onDestroy,
            }
        )

        const modalEl = document.body.querySelector('.simple-modal')
        expect(modalEl?.getAttribute('data-open')).toBe('true')

        // Phase A: close() 被调用
        handle.close({ action: 'cancel' })
        await nextTick()

        // 验证 Phase A: open 置为 false，通知 onClose 钩子，但 DOM 容器在过渡期内尚未被移除
        expect(modalEl?.getAttribute('data-open')).toBe('false')
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(onDestroy).not.toHaveBeenCalled()
        expect(document.body.querySelector('.simple-modal')).not.toBeNull()

        // 时间推进 299ms，仍处于过渡窗口，不执行 GC
        vi.advanceTimersByTime(299)
        expect(document.body.querySelector('.simple-modal')).not.toBeNull()

        // 时间推进至 300ms，触发 Phase B 物理 GC
        vi.advanceTimersByTime(1)
        expect(onDestroy).toHaveBeenCalledTimes(1)
        expect(document.body.querySelector('.simple-modal')).toBeNull()

        // 验证 promise 正确兑现
        const result = await handle.promise
        expect(result).toEqual({ action: 'cancel' })
    })

    it('should immediately clean up when destroy() is called directly', async () => {
        const onClose = vi.fn()
        const onDestroy = vi.fn()

        const handle = mountOverlay(
            SimpleModal,
            {},
            {
                transitionDuration: 300,
                onClose,
                onDestroy,
            }
        )

        expect(document.body.querySelector('.simple-modal')).not.toBeNull()

        handle.destroy({ action: 'destroy' })
        expect(onDestroy).toHaveBeenCalledTimes(1)
        // 直接 destroy() 不触发 onClose
        expect(onClose).not.toHaveBeenCalled()
        expect(document.body.querySelector('.simple-modal')).toBeNull()

        const result = await handle.promise
        expect(result).toEqual({ action: 'destroy' })
    })

    it('settles the default destroy result before notifying cleanup callbacks', async () => {
        let resolveDuringCleanup: (() => void) | undefined
        const onDestroy = vi.fn(() => resolveDuringCleanup?.())
        const handle = mountOverlay(SimpleModal, ({ resolve }) => {
            resolveDuringCleanup = () => resolve('cleanup result')
            return { title: 'Destroy Test' }
        }, {
            defaultResults: { close: 'closed', destroy: 'destroyed' },
            onDestroy,
        })

        expectTypeOf(handle.promise).toEqualTypeOf<Promise<string>>()
        handle.destroy()

        await expect(handle.promise).resolves.toBe('destroyed')
        expect(onDestroy).toHaveBeenCalledTimes(1)
    })

    it.each(['close', 'destroy'] as const)('settles a result-less %s without defaults', async (action) => {
        const title = 'Result-less Modal'
        const options: MountOverlayOptions = { modal: false, transitionDuration: 0 }
        const handle = mountOverlay<{ title: string }, string>(SimpleModal, { title }, options)

        expectTypeOf(handle.promise).toEqualTypeOf<Promise<string | undefined>>()
        handle[action]()

        await expect(handle.promise).resolves.toBeUndefined()
    })

    it.each([
        { callback: 'resolve', close: undefined, result: undefined, defaults: undefined },
        { callback: 'destroy', close: 'accepted', result: 'accepted', defaults: undefined },
        { callback: 'none', close: undefined, result: undefined, defaults: undefined },
        { callback: 'none', close: 'accepted', result: 'accepted', defaults: undefined },
        { callback: 'resolve', close: undefined, result: 'closed', defaults: { close: 'closed', destroy: 'destroyed' } },
        { callback: 'destroy', close: 'accepted', result: 'accepted', defaults: { close: 'closed', destroy: 'destroyed' } },
    ])('settles a close with $callback observer, $close result and $defaults defaults', async ({ callback, close, result, defaults }) => {
        const onDestroy = vi.fn()
        const ObservedModal = defineComponent({
            props: { onOpen: { type: Function, required: true } },
            setup(props) {
                props.onOpen()
                return () => null
            },
        })
        const options = { onDestroy, transitionDuration: 0 }
        const handle = mountOverlay<{ onOpen: () => void }, string>(
            ObservedModal,
            context => ({
                onOpen: () => watch(context.isOpen, (open) => {
                    if (open) return
                    if (callback === 'resolve') context.resolve('observed result')
                    if (callback === 'destroy') context.destroy('observed result')
                }, { flush: 'sync' }),
            }),
            defaults ? { ...options, defaultResults: defaults } : options,
        )

        handle.close(close)

        await expect(handle.promise).resolves.toBe(result)
        expect(onDestroy).toHaveBeenCalledTimes(1)
        expect(vi.getTimerCount()).toBe(0)
    })

    it('should manage LIFO stack and automatically increment z-index based on defaults', async () => {
        const handle1 = mountOverlay(SimpleModal, { title: 'Modal 1' })
        const handle2 = mountOverlay(SimpleModal, { title: 'Modal 2' })
        const handle3 = mountOverlay(SimpleModal, { title: 'Modal 3' })

        const modals = document.body.querySelectorAll('.simple-modal')
        expect(modals.length).toBe(3)

        const z1 = Number((modals[0] as HTMLElement).style.zIndex)
        const z2 = Number((modals[1] as HTMLElement).style.zIndex)
        const z3 = Number((modals[2] as HTMLElement).style.zIndex)

        expect(z1).toBe(DEFAULT_OVERLAY_Z_INDEX)
        expect(z2).toBe(DEFAULT_OVERLAY_Z_INDEX + OVERLAY_Z_INDEX_STEP)
        expect(z3).toBe(DEFAULT_OVERLAY_Z_INDEX + OVERLAY_Z_INDEX_STEP * 2)

        handle3.destroy()
        handle2.destroy()
        handle1.destroy()
    })

    it('should destroy all active overlays and clean up DOM when destroyAllOverlays() is called', async () => {
        mountOverlay(SimpleModal, { title: 'Modal A' })
        mountOverlay(SimpleModal, { title: 'Modal B' })
        expect(document.body.querySelectorAll('.simple-modal').length).toBe(2)

        destroyAllOverlays()
        expect(document.body.querySelectorAll('.simple-modal').length).toBe(0)
    })

    it('should not increment modal stack depth when modal=false is specified', async () => {
        const handle1 = mountOverlay(SimpleModal, { title: 'Modal 1' })
        // 非模态挂载（如常驻通知架）
        const handleNonModal = mountOverlay(SimpleModal, { title: 'Non Modal' }, { modal: false, zIndex: 5000 })
        const handle2 = mountOverlay(SimpleModal, { title: 'Modal 2' })

        const modals = document.body.querySelectorAll('.simple-modal')
        expect(modals.length).toBe(3)

        const z1 = Number((modals[0] as HTMLElement).style.zIndex)
        const zNonModal = Number((modals[1] as HTMLElement).style.zIndex)
        const z2 = Number((modals[2] as HTMLElement).style.zIndex)

        expect(z1).toBe(DEFAULT_OVERLAY_Z_INDEX)
        expect(zNonModal).toBe(5000)
        // handle2 仅为模态栈深第 2 层
        expect(z2).toBe(DEFAULT_OVERLAY_Z_INDEX + OVERLAY_Z_INDEX_STEP)

        handle1.destroy()
        handleNonModal.destroy()
        handle2.destroy()
    })

    it('should support propsFactory function for dynamic and reactive binding', async () => {
        let capturedContext: unknown = null

        const handle = mountOverlay(SimpleModal, (context) => {
            capturedContext = context
            return {
                title: 'Factory Modal',
                zIndex: context.zIndex,
                open: context.isOpen.value,
            }
        })

        expect(capturedContext).toBeDefined()
        expect((capturedContext as any).zIndex).toBe(DEFAULT_OVERLAY_Z_INDEX)
        expect((capturedContext as any).isOpen.value).toBe(true)

        handle.destroy()
    })

    it('should forward custom appContext if provided in options', async () => {
        const { createApp } = await import('vue')
        const dummyApp = createApp({})
        dummyApp.provide('testKey', 'testValue')

        const handle = mountOverlay(
            SimpleModal,
            {},
            { appContext: dummyApp._context }
        )
        expect(document.body.querySelector('.simple-modal')).not.toBeNull()
        handle.destroy()
    })

    it('settles with the close default without mounting during SSR', async () => {
        vi.spyOn(envModule, 'canUseDocumentBody').mockReturnValue(false)

        const options: MountOverlayOptions = { modal: false }
        const handle = mountOverlay(SimpleModal, { title: 'SSR Modal' }, options)
        const configured = mountOverlay(SimpleModal, {}, {
            defaultResults: { close: 'closed', destroy: 'destroyed' },
        })

        expect(document.body.querySelector('.simple-modal')).toBeNull()
        expectTypeOf(handle.promise).toEqualTypeOf<Promise<unknown>>()

        handle.close('client result')
        configured.destroy('client result')
        await expect(handle.promise).resolves.toBeUndefined()
        await expect(configured.promise).resolves.toBe('closed')
    })
})
