import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_AUTOPLAY_INTERVAL_MS, GLITCH_AUTOPLAY_ACTIVE_DURATION_MS, GLITCH_MIN_INTERVAL_MS } from '@/lib/defaults'
import { useGlitchEffect, type UseGlitchEffectOptions } from './useGlitchEffect'

interface HarnessApi {
    isActive: Readonly<Ref<boolean>>
    play: () => void
    stop: () => void
    startAutoplay: () => void
    stopAutoplay: () => void
    onMouseEnter: () => void
    onMouseLeave: () => void
    onClick: () => void
}

function createMediaQuery(matches: boolean): MediaQueryList {
    return {
        matches,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    } as unknown as MediaQueryList
}

describe('useGlitchEffect', () => {
    let originalMatchMedia: typeof window.matchMedia

    beforeEach(() => {
        vi.useFakeTimers()
        originalMatchMedia = window.matchMedia
        window.matchMedia = vi.fn(() => createMediaQuery(false)) as unknown as typeof window.matchMedia
    })

    afterEach(() => {
        window.matchMedia = originalMatchMedia
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    function mountHarness(options: UseGlitchEffectOptions = {}) {
        let api: HarnessApi | undefined
        const wrapper = mount(defineComponent({
            setup() {
                api = useGlitchEffect(options)
                return { api }
            },
            template: '<div />',
        }))
        if (!api) throw new Error('useGlitchEffect harness was not initialized')
        return { wrapper, api }
    }

    it('keeps play and stop unconditional for the standalone composable', () => {
        const { wrapper, api } = mountHarness({ disabled: true, trigger: 'none' })

        api.play()
        expect(api.isActive.value).toBe(true)
        api.stop()
        expect(api.isActive.value).toBe(false)

        wrapper.unmount()
    })

    it('does not create effect resources while preserving explicit play semantics', async () => {
        const enabled = ref(false)
        const { wrapper, api } = mountHarness({ enabled, trigger: 'autoplay' })

        await nextTick()
        expect(window.matchMedia).not.toHaveBeenCalled()
        expect(vi.getTimerCount()).toBe(0)

        api.startAutoplay()
        api.play()
        expect(api.isActive.value).toBe(true)
        expect(vi.getTimerCount()).toBe(0)

        enabled.value = true
        await nextTick()
        expect(window.matchMedia).toHaveBeenCalledTimes(1)
        expect(vi.getTimerCount()).toBe(1)

        enabled.value = false
        await nextTick()
        expect(api.isActive.value).toBe(false)
        expect(vi.getTimerCount()).toBe(0)

        wrapper.unmount()
    })

    it('切换触发方式时清除前一种交互的激活状态', async () => {
        const trigger = ref<'click' | 'none' | 'hover' | 'autoplay'>('click')
        const { wrapper, api } = mountHarness({ trigger })
        api.onClick()
        expect(api.isActive.value).toBe(true)
        trigger.value = 'none'
        await nextTick()
        expect(api.isActive.value).toBe(false)
        trigger.value = 'hover'
        await nextTick()
        api.onMouseEnter()
        expect(api.isActive.value).toBe(true)
        trigger.value = 'autoplay'
        await nextTick()
        expect(api.isActive.value).toBe(false)
        expect(vi.getTimerCount()).toBe(0)
        api.onMouseLeave()
        expect(vi.getTimerCount()).toBe(1)
        wrapper.unmount()
    })

    it('指针停留时修改间隔和切换禁用状态都保持暂停', async () => {
        const interval = ref(DEFAULT_AUTOPLAY_INTERVAL_MS)
        const disabled = ref(false)
        const { wrapper, api } = mountHarness({ interval, disabled, trigger: 'autoplay' })
        api.onMouseEnter()
        interval.value += GLITCH_MIN_INTERVAL_MS
        await nextTick()
        expect(vi.getTimerCount()).toBe(0)
        disabled.value = true
        await nextTick()
        disabled.value = false
        await nextTick()
        expect(vi.getTimerCount()).toBe(0)
        api.onMouseLeave()
        await vi.advanceTimersByTimeAsync(interval.value)
        expect(api.isActive.value).toBe(true)
        api.stopAutoplay()
        expect(api.isActive.value).toBe(false)
        expect(vi.getTimerCount()).toBe(0)
        wrapper.unmount()
    })

    it('keeps the current pulse stop deadline when the autoplay interval changes', async () => {
        const interval = ref(DEFAULT_AUTOPLAY_INTERVAL_MS)
        const { wrapper, api } = mountHarness({ trigger: 'autoplay', interval })

        await vi.advanceTimersByTimeAsync(interval.value)
        expect(api.isActive.value).toBe(true)

        interval.value += GLITCH_AUTOPLAY_ACTIVE_DURATION_MS
        await nextTick()
        await vi.advanceTimersByTimeAsync(GLITCH_AUTOPLAY_ACTIVE_DURATION_MS)

        expect(api.isActive.value).toBe(false)
        wrapper.unmount()
    })

    it('leaves an inactive gap when the configured interval is below the active duration', async () => {
        const { wrapper, api } = mountHarness({ trigger: 'autoplay', interval: GLITCH_MIN_INTERVAL_MS })

        const effectiveInterval = GLITCH_AUTOPLAY_ACTIVE_DURATION_MS + GLITCH_MIN_INTERVAL_MS
        await vi.advanceTimersByTimeAsync(GLITCH_AUTOPLAY_ACTIVE_DURATION_MS + effectiveInterval)

        expect(api.isActive.value).toBe(false)
        wrapper.unmount()
    })
})
