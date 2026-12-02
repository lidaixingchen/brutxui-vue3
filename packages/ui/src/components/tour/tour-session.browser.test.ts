import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import Tour from './Tour.vue'
import type { TourStep } from './types'
import { POPOVER_GAP_PX } from './tour-popover-position'

const TARGET_SIZE = 36
const SCROLL_DELTA = 24
const TARGET_LABELS = ['First step', 'Second step']
const HOLE_EDGE_INSET = 4

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    vi.restoreAllMocks()
})

function mountTour() {
    const open = ref(false)
    const current = ref(0)
    const showTour = ref(true)
    const onSkip = vi.fn()
    const onClose = vi.fn()
    const onFinish = vi.fn()
    const onOpenUpdate = vi.fn((value: boolean) => { open.value = value })
    const onStepUpdate = vi.fn((value: number) => { current.value = value })
    const targets = ['tour-first', 'tour-second']
    const steps: TourStep[] = targets.map((target, index) => ({
        target: `#${target}`,
        title: TARGET_LABELS[index],
        placement: 'bottom',
    }))
    mounted = mount(defineComponent({
        provide: { [LOCALE_INJECTION_KEY]: en },
        setup: () => () => h('div', {}, [
            h('style', '.brutx-tour > canvas, .brutx-tour > [role=dialog] { position: fixed; top: 0; left: 0; }'),
            h('button', { id: 'tour-trigger' }, 'Open tour'),
            h('input', { id: 'tour-input', value: 'abcdef' }),
            h('div', { id: 'tour-outer', style: 'height: 300px; overflow: auto' }, [
                h('div', { style: 'padding: 32px 0 180px' }, [
                    h('div', { id: 'tour-inner', style: 'height: 210px; overflow: auto' }, [
                        h('div', { style: 'padding: 80px 0 240px 200px' }, targets.map(target =>
                            h('div', { id: target, style: { width: `${TARGET_SIZE}px`, height: `${TARGET_SIZE}px` } }))),
                    ]),
                ]),
            ]),
            showTour.value ? h(Tour, {
                steps,
                current: current.value,
                open: open.value,
                'onUpdate:open': onOpenUpdate,
                'onUpdate:current': onStepUpdate,
                onSkip,
                onClose,
                onFinish,
            }) : null,
        ]),
    }))
    const root = mounted.element
    const element = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
    return { open, current, showTour, onSkip, onClose, onFinish, onOpenUpdate, onStepUpdate, element }
}

function nextFrame(): Promise<void> {
    return new Promise(resolve => { requestAnimationFrame(() => { resolve() }) })
}

describe('Tour 会话', () => {
    it('从面板焦点跳过一次并还原触发器焦点', async () => {
        const tour = mountTour()
        const trigger = tour.element('#tour-trigger')
        trigger.focus()
        tour.open.value = true

        await expect.poll(() => tour.element('[role="dialog"] button') === document.activeElement).toBe(true)
        await userEvent.keyboard('{Escape}')
        expect(tour.onOpenUpdate.mock.calls).toEqual([[false]])
        expect(tour.onSkip).toHaveBeenCalledTimes(1)
        expect(tour.onClose).toHaveBeenCalledTimes(1)
        await expect.poll(() => document.activeElement).toBe(trigger)
        await userEvent.keyboard('{Escape}')
        expect(tour.onSkip).toHaveBeenCalledTimes(1)
    })

    it('保留面板按钮和页面表单的原生键盘交互', async () => {
        const tour = mountTour()
        tour.open.value = true
        await expect.poll(() => tour.element('[role="dialog"] button') === document.activeElement).toBe(true)

        await userEvent.tab()
        expect(document.activeElement).toBe([...tour.element('[role="dialog"]').querySelectorAll('button')].at(-1))
        await userEvent.keyboard('{Enter}')
        expect(tour.onStepUpdate.mock.calls).toEqual([[1]])
        expect(tour.onFinish).not.toHaveBeenCalled()

        const input = tour.element<HTMLInputElement>('#tour-input')
        input.focus()
        input.setSelectionRange(3, 3)
        await userEvent.keyboard('{ArrowLeft}{Enter}{Escape}')
        expect(input.selectionStart).toBe(2)
        expect(document.activeElement).toBe(input)
        expect(tour.onStepUpdate).toHaveBeenCalledTimes(1)
        expect(tour.onSkip).not.toHaveBeenCalled()
        expect(tour.onFinish).not.toHaveBeenCalled()
    })

    it('在两层容器滚动后同步更新面板位置和遮罩镂空', async () => {
        const tour = mountTour()
        const target = tour.element('#tour-first')
        const panel = () => tour.element('[role="dialog"]')
        const canvas = () => tour.element<HTMLCanvasElement>('canvas')
        const expectedTop = () => Math.round(target.getBoundingClientRect().bottom + POPOVER_GAP_PX)
        const alphaAt = (x: number, y: number) => canvas().getContext('2d')!
            .getImageData(Math.round(x * window.devicePixelRatio), Math.round(y * window.devicePixelRatio), 1, 1).data[3]

        tour.open.value = true
        await expect.poll(() => panel()?.getBoundingClientRect().top === expectedTop()).toBe(true)
        const before = target.getBoundingClientRect()
        const scrollY = window.scrollY
        const x = before.left + before.width / 2
        const previousHoleY = before.bottom - HOLE_EDGE_INSET
        expect(alphaAt(x, previousHoleY)).toBe(0)

        for (const container of ['#tour-inner', '#tour-outer']) {
            const oldTop = target.getBoundingClientRect().top
            tour.element(container).scrollTop += SCROLL_DELTA
            expect(target.getBoundingClientRect().top).toBe(oldTop - SCROLL_DELTA)
            await expect.poll(() => panel().getBoundingClientRect().top).toBe(expectedTop())
            const rect = target.getBoundingClientRect()
            expect(alphaAt(x, rect.top + rect.height / 2)).toBe(0)
            expect(alphaAt(x, previousHoleY)).toBeGreaterThan(0)
        }
        expect(window.scrollY).toBe(scrollY)
    })

    it('快速切步、关闭、重开和卸载时清理各步的观察及待执行定位', async () => {
        const activeTargets = new Map<ResizeObserver, Set<Element>>()
        const observe = ResizeObserver.prototype.observe
        const disconnect = ResizeObserver.prototype.disconnect
        vi.spyOn(ResizeObserver.prototype, 'observe').mockImplementation(function (this: ResizeObserver, target, options) {
            const targets = activeTargets.get(this) ?? new Set()
            targets.add(target)
            activeTargets.set(this, targets)
            observe.call(this, target, options)
        })
        vi.spyOn(ResizeObserver.prototype, 'disconnect').mockImplementation(function (this: ResizeObserver) {
            activeTargets.delete(this)
            disconnect.call(this)
        })

        const tour = mountTour()
        const trigger = tour.element('#tour-trigger')
        const first = tour.element('#tour-first')
        const second = tour.element('#tour-second')
        const trackedTargets = () => [...activeTargets.values()].flatMap(targets => [...targets])
        const firstRect = vi.spyOn(first, 'getBoundingClientRect')
        const secondRect = vi.spyOn(second, 'getBoundingClientRect')
        const skipButton = () => tour.element('[role="dialog"] button')

        // 定位启动后立刻关闭，以覆盖旧步骤跨 nextTick 的清理。
        const firstScroll = vi.spyOn(first, 'scrollIntoView').mockImplementationOnce(() => { tour.open.value = false })
        trigger.focus()
        tour.open.value = true
        await expect.poll(() => firstScroll.mock.calls.length).toBe(1)
        await nextFrame()
        await nextFrame()
        expect(trackedTargets()).toEqual([])
        expect(document.activeElement).toBe(trigger)

        tour.open.value = true
        await expect.poll(() => document.activeElement === skipButton()).toBe(true)
        const inner = tour.element('#tour-inner')
        inner.dispatchEvent(new Event('scroll'))
        inner.dispatchEvent(new Event('scroll'))
        tour.current.value = 1
        await nextTick()
        firstRect.mockClear()

        await expect.poll(() => trackedTargets().includes(second)).toBe(true)
        expect(trackedTargets()).not.toContain(first)
        await nextFrame()
        expect(firstRect).not.toHaveBeenCalled()
        expect(tour.element('[role="dialog"]').getAttribute('aria-label')).toBe('Second step')
        expect(document.activeElement).toBe(skipButton())

        inner.dispatchEvent(new Event('scroll'))
        inner.dispatchEvent(new Event('scroll'))
        tour.open.value = false
        await nextTick()
        expect(document.activeElement).toBe(trigger)
        tour.current.value = 0
        tour.open.value = true
        await expect.poll(() => document.activeElement === skipButton()).toBe(true)
        expect(trackedTargets()).toContain(first)
        expect(trackedTargets()).not.toContain(second)

        inner.dispatchEvent(new Event('scroll'))
        inner.dispatchEvent(new Event('scroll'))
        tour.showTour.value = false
        await nextTick()
        firstRect.mockClear()
        secondRect.mockClear()
        await nextFrame()
        expect(trackedTargets()).toEqual([])
        expect(firstRect).not.toHaveBeenCalled()
        expect(secondRect).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(trigger)
        await userEvent.keyboard('{Escape}')
        expect(tour.onSkip).not.toHaveBeenCalled()
    })
})
