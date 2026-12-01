import { defineComponent, h, nextTick, reactive, shallowRef } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useInfiniteScroll, type UseInfiniteScrollOptions } from './useInfiniteScroll'

const TEST_DELAY_MS = 200
const ADVANCE_STEP_MS = 50

const mocks = vi.hoisted(() => {
    class MockIntersectionObserver {
        static instances: MockIntersectionObserver[] = []
        static defaultIntersecting = true
        callback: IntersectionObserverCallback
        observe: ReturnType<typeof vi.fn>
        unobserve: ReturnType<typeof vi.fn>
        disconnect: ReturnType<typeof vi.fn>
        private targets = new Set<Element>()

        constructor(callback: IntersectionObserverCallback) {
            this.callback = callback
            this.observe = vi.fn((target: Element) => {
                this.targets.add(target)
                queueMicrotask(() => {
                    if (!this.targets.has(target)) return
                    this.callback(
                        [{ isIntersecting: MockIntersectionObserver.defaultIntersecting, target }] as IntersectionObserverEntry[],
                        this as unknown as IntersectionObserver,
                    )
                })
            })
            this.unobserve = vi.fn((target: Element) => this.targets.delete(target))
            this.disconnect = vi.fn(() => this.targets.clear())
            MockIntersectionObserver.instances.push(this)
        }

        triggerIntersect(target: Element, isIntersecting: boolean) {
            if (!this.targets.has(target)) return
            this.deliverEntry(target, isIntersecting)
        }

        deliverEntry(target: Element, isIntersecting: boolean) {
            this.callback(
                [{ isIntersecting, target }] as IntersectionObserverEntry[],
                this as unknown as IntersectionObserver,
            )
        }
    }
    return {
        MockIntersectionObserver,
        mockHasIntersectionObserver: { value: true },
    }
})

vi.mock('@/lib/env', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/env')>()
    return {
        ...actual,
        get hasIntersectionObserver() {
            return mocks.mockHasIntersectionObserver.value
        },
        getIntersectionObserverCtor: () => mocks.MockIntersectionObserver,
    }
})

function createTestHarness(options: UseInfiniteScrollOptions) {
    let hookResult: ReturnType<typeof useInfiniteScroll> | undefined
    const target = shallowRef<HTMLElement | null>(null)

    const TestComponent = defineComponent({
        setup() {
            hookResult = useInfiniteScroll(target, options)
            return () => h('div', { ref: target, id: 'scroll-target' })
        },
    })

    const wrapper = mount(TestComponent, { attachTo: document.body })
    return { wrapper, target, getHook: () => hookResult! }
}

async function advanceOneDelay() {
    await vi.advanceTimersByTimeAsync(TEST_DELAY_MS + ADVANCE_STEP_MS)
}

function deferredLoad() {
    let resolve!: () => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<void>((fulfill, fail) => {
        resolve = fulfill
        reject = fail
    })
    return { promise, resolve, reject }
}

describe('useInfiniteScroll', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        mocks.MockIntersectionObserver.instances.length = 0
        mocks.MockIntersectionObserver.defaultIntersecting = true
        mocks.mockHasIntersectionObserver.value = true
    })

    afterEach(() => {
        vi.useRealTimers()
        document.body.innerHTML = ''
    })

    it('immediate=true 挂载时触发初次加载', async () => {
        const onLoad = vi.fn()
        createTestHarness({ onLoad, delay: TEST_DELAY_MS })

        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(1)
    })

    it('初始目标相交后切换到视口外，挂载加载仍执行一次', async () => {
        const onLoad = vi.fn()
        const { wrapper, target } = createTestHarness({ onLoad, delay: TEST_DELAY_MS })
        await nextTick()
        const next = document.createElement('div')
        wrapper.element.append(next)
        mocks.MockIntersectionObserver.defaultIntersecting = false
        target.value = next
        await nextTick()

        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()
    })

    it('immediate=false 初始目标未入视口时挂载不触发加载', async () => {
        mocks.MockIntersectionObserver.defaultIntersecting = false
        const onLoad = vi.fn()
        createTestHarness({ onLoad, immediate: false, delay: TEST_DELAY_MS })

        await advanceOneDelay()
        expect(onLoad).not.toHaveBeenCalled()
    })

    it('切换目标后取消旧目标排队的加载，只响应当前目标的回报', async () => {
        mocks.MockIntersectionObserver.defaultIntersecting = false
        const onLoad = vi.fn()
        const { wrapper, target } = createTestHarness({ onLoad, immediate: false })
        const [firstObserver] = mocks.MockIntersectionObserver.instances
        const first = target.value!
        const second = document.createElement('div')
        wrapper.element.append(second)

        firstObserver.triggerIntersect(first, true)
        target.value = second
        firstObserver.deliverEntry(first, true)
        await nextTick()
        expect(first.isConnected).toBe(true)
        expect(firstObserver.disconnect).toHaveBeenCalledOnce()
        const [, secondObserver] = mocks.MockIntersectionObserver.instances
        expect(secondObserver.observe).toHaveBeenCalledExactlyOnceWith(second)

        firstObserver.deliverEntry(first, true)
        secondObserver.deliverEntry(first, true)
        await advanceOneDelay()
        expect(onLoad).not.toHaveBeenCalled()

        secondObserver.triggerIntersect(second, true)
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()
    })

    it('目标变空时释放观察器，同一批切换与复位只检查最终目标', async () => {
        mocks.MockIntersectionObserver.defaultIntersecting = false
        const onLoad = vi.fn()
        const { wrapper, target, getHook } = createTestHarness({ onLoad, immediate: false })
        const [firstObserver] = mocks.MockIntersectionObserver.instances
        const first = target.value!
        const intermediate = document.createElement('div')
        const final = document.createElement('div')
        wrapper.element.append(intermediate, final)

        target.value = null
        await nextTick()
        expect(firstObserver.disconnect).toHaveBeenCalledOnce()

        target.value = intermediate
        getHook().resetLoading()
        target.value = final
        getHook().resetLoading()
        await nextTick()
        expect(mocks.MockIntersectionObserver.instances).toHaveLength(2)
        const [, currentObserver] = mocks.MockIntersectionObserver.instances
        expect(currentObserver.observe).toHaveBeenCalledExactlyOnceWith(final)
        firstObserver.deliverEntry(first, true)
        await advanceOneDelay()
        expect(onLoad).not.toHaveBeenCalled()

        getHook().resetLoading()
        currentObserver.deliverEntry(final, true)
        await nextTick()
        currentObserver.deliverEntry(final, true)
        await advanceOneDelay()
        expect(currentObserver.disconnect).toHaveBeenCalledOnce()
        expect(onLoad).not.toHaveBeenCalled()

        const [, , refreshedObserver] = mocks.MockIntersectionObserver.instances
        expect(refreshedObserver.observe).toHaveBeenCalledExactlyOnceWith(final)
        refreshedObserver.triggerIntersect(final, true)
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()
    })

    it('替换目标时保留已开始的加载锁，重新启用时观察最新目标', async () => {
        const first = deferredLoad()
        const onLoad = vi.fn().mockReturnValueOnce(first.promise)
        const options = reactive({ onLoad, immediate: false, disabled: false })
        const { wrapper, target, getHook } = createTestHarness(options)
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()
        expect(getHook().isLoading.value).toBe(true)

        const next = document.createElement('div')
        wrapper.element.append(next)
        target.value = next
        await nextTick()
        const [, secondObserver] = mocks.MockIntersectionObserver.instances
        expect(secondObserver.observe).toHaveBeenCalledExactlyOnceWith(next)
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()

        first.resolve()
        options.disabled = true
        await nextTick()
        expect(secondObserver.disconnect).toHaveBeenCalledOnce()
        target.value = wrapper.element as HTMLElement
        await nextTick()
        expect(mocks.MockIntersectionObserver.instances).toHaveLength(2)
        expect(getHook().isLoading.value).toBe(true)

        options.disabled = false
        await nextTick()
        const [, , enabledObserver] = mocks.MockIntersectionObserver.instances
        expect(enabledObserver.observe).toHaveBeenCalledExactlyOnceWith(wrapper.element)
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(2)
    })

    it('禁用时释放当前观察并取消排队的加载', async () => {
        mocks.MockIntersectionObserver.defaultIntersecting = false
        const onLoad = vi.fn()
        const options = reactive({ onLoad, immediate: false, disabled: false })
        const { target } = createTestHarness(options)
        const [observer] = mocks.MockIntersectionObserver.instances
        observer.triggerIntersect(target.value!, true)

        options.disabled = true
        await nextTick()
        observer.deliverEntry(target.value!, true)
        await advanceOneDelay()
        expect(observer.disconnect).toHaveBeenCalledOnce()
        expect(onLoad).not.toHaveBeenCalled()
    })

    it('旧目标的请求失败后重新检查新目标，同一目标失败时等待新的相交事件', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
        const first = deferredLoad()
        const second = deferredLoad()
        const onLoad = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
        const { wrapper, target, getHook } = createTestHarness({ onLoad, immediate: false })
        await advanceOneDelay()
        const next = document.createElement('div')
        wrapper.element.append(next)
        target.value = next
        await nextTick()
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()

        first.reject(new Error('旧目标加载失败'))
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(2)
        expect(getHook().isLoading.value).toBe(true)

        second.reject(new Error('当前目标加载失败'))
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(2)
        expect(getHook().isLoading.value).toBe(false)
        consoleError.mockRestore()
    })

    it('重新启用后的请求拥有独立加载锁', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
        const first = deferredLoad()
        const second = deferredLoad()
        const onLoad = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
        const options = reactive({ onLoad, immediate: false, disabled: false })
        const { target, getHook } = createTestHarness(options)
        await advanceOneDelay()
        options.disabled = true
        await nextTick()
        options.disabled = false
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(2)

        first.reject(new Error('旧请求延迟失败'))
        await advanceOneDelay()
        expect(getHook().isLoading.value).toBe(true)
        const [, observer] = mocks.MockIntersectionObserver.instances
        observer.triggerIntersect(target.value!, false)
        observer.triggerIntersect(target.value!, true)
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(2)
        second.resolve()
        consoleError.mockRestore()
    })

    it('卸载时清除防抖任务和旧回报，复位后保持停止', async () => {
        mocks.MockIntersectionObserver.defaultIntersecting = false
        const onLoad = vi.fn()
        const { wrapper, target, getHook } = createTestHarness({ onLoad, immediate: false })
        const [observer] = mocks.MockIntersectionObserver.instances
        const element = target.value!
        observer.triggerIntersect(element, true)

        wrapper.unmount()
        expect(observer.disconnect).toHaveBeenCalledOnce()
        observer.deliverEntry(element, true)
        target.value = element
        getHook().resetLoading()
        await advanceOneDelay()
        expect(onLoad).not.toHaveBeenCalled()
    })

    it('无 IntersectionObserver 降级环境下，immediate=false 挂载不加载，但 resetLoading 主动触发加载', async () => {
        mocks.mockHasIntersectionObserver.value = false
        const onLoad = vi.fn()
        const { getHook } = createTestHarness({
            onLoad,
            immediate: false,
            delay: TEST_DELAY_MS,
        })

        // 挂载时不触发
        await advanceOneDelay()
        expect(onLoad).not.toHaveBeenCalled()

        // 业务主动复位：应无条件保守触发一次加载
        getHook().resetLoading()
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(1)
    })

    it('降级环境中在同一批替换目标和复位仍触发一次加载', async () => {
        mocks.mockHasIntersectionObserver.value = false
        const onLoad = vi.fn()
        const { wrapper, target, getHook } = createTestHarness({ onLoad, immediate: false })
        const next = document.createElement('div')
        wrapper.element.append(next)
        target.value = next
        getHook().resetLoading()

        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledOnce()
    })

    it('disabled=true 时 resetLoading 不会触发加载', async () => {
        mocks.mockHasIntersectionObserver.value = false
        const onLoad = vi.fn()
        const { getHook } = createTestHarness({
            onLoad,
            disabled: true,
            delay: TEST_DELAY_MS,
        })

        getHook().resetLoading()
        await advanceOneDelay()
        expect(onLoad).not.toHaveBeenCalled()
    })

    it('onLoad 抛错后能够正常复位，后续 resetLoading 仍能继续触发', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        let failCount = 1
        const onLoad = vi.fn(async () => {
            if (failCount > 0) {
                failCount--
                throw new Error('网络异常')
            }
        })

        const { getHook } = createTestHarness({
            onLoad,
            delay: TEST_DELAY_MS,
        })

        // 首次加载（挂载触发）抛错
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(1)
        expect(consoleErrorSpy).toHaveBeenCalled()

        // 主动复位并重试
        getHook().resetLoading()
        await advanceOneDelay()
        expect(onLoad).toHaveBeenCalledTimes(2)

        consoleErrorSpy.mockRestore()
    })
})
