import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import Countdown from './Countdown.vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { formatCountdown } from './countdown-format'

const NOW = 1700000000000
const SECOND_MS = 1000
const MINUTE_MS = 60 * SECOND_MS
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

describe('Countdown', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.restoreAllMocks()
        vi.useRealTimers()
    })

    it('renders formatted remaining time based on target timestamp', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        // 1 hour, 2 minutes, 3 seconds in the future
        const target = now + (1 * 3600 + 2 * 60 + 3) * 1000
        const wrapper = mount(Countdown, {
            props: { value: target },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.text()).toContain('01:02:03')
    })

    it('supports custom formats with days and escaped literals', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        // 2 days, 3 hours, 4 minutes, 5 seconds
        const target = now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000
        const wrapper = mount(Countdown, {
            props: {
                value: target,
                format: 'DD [天] HH:mm:ss',
            },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.text()).toContain('02 天 03:04:05')
    })

    it('supports millisecond format token SSS', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const target = now + 5123
        const wrapper = mount(Countdown, {
            props: {
                value: target,
                format: 'ss.SSS',
            },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.text()).toContain('05.123')
    })

    it('ticks and updates remaining time on timer advance', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const target = now + 5000
        const wrapper = mount(Countdown, {
            props: { value: target },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.text()).toContain('00:00:05')

        // Advance by 1 second
        vi.advanceTimersByTime(1000)
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toContain('00:00:04')

        // Advance by 2 more seconds
        vi.advanceTimersByTime(2000)
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toContain('00:00:02')
    })

    it('shows the final second up to the deadline when a timer runs late', async () => {
        const now = vi.spyOn(Date, 'now').mockReturnValue(NOW)
        const deadline = NOW + 2 * SECOND_MS
        const wrapper = mount(Countdown, { props: { value: deadline } })
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toContain('00:00:02')

        now.mockReturnValue(NOW + SECOND_MS + 1)
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(wrapper.text()).toContain('00:00:01')
        expect(wrapper.emitted('change')).toEqual([[SECOND_MS - 1]])

        now.mockReturnValue(deadline - 1)
        await vi.advanceTimersByTimeAsync(SECOND_MS - 2)
        expect(wrapper.text()).toContain('00:00:01')
        expect(wrapper.emitted('finish')).toBeUndefined()

        now.mockReturnValue(deadline)
        await vi.advanceTimersByTimeAsync(1)
        expect(wrapper.text()).toContain('00:00:00')
        expect(wrapper.emitted('change')).toEqual([[SECOND_MS - 1], [0]])
        expect(wrapper.emitted('finish')).toHaveLength(1)
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(wrapper.emitted('finish')).toHaveLength(1)
        wrapper.unmount()
    })

    it.each([
        [SECOND_MS, 's [SSS]', '1 SSS'],
        [MINUTE_MS, 'mm:ss', '01:00'],
        [HOUR_MS, 'HH:mm:ss', '01:00:00'],
        [DAY_MS, 'DD HH:mm:ss', '01 00:00:00'],
        [SECOND_MS, 'ss.S', '00.9'],
        [SECOND_MS, 'ss.SS', '00.99'],
        [SECOND_MS, 'ss.SSS', '00.999'],
        [SECOND_MS, 'SSS [ss]', '999 ss'],
        [SECOND_MS, 'mm [ss]', '00 ss'],
    ])('formats %i minus 1 ms with %s as %s', async (boundary, format, expected) => {
        vi.setSystemTime(NOW)
        const wrapper = mount(Countdown, { props: { value: NOW + boundary - 1, format } })
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toBe(expected)
        wrapper.unmount()
    })

    it('updates slot display and timing when the target and format change', async () => {
        vi.setSystemTime(NOW)
        const onChange = vi.fn()
        const onFinish = vi.fn()
        const wrapper = mount(Countdown, {
            props: { value: NOW + 2 * SECOND_MS, onChange, onFinish },
            slots: {
                default: ({ remaining, formatted }: { remaining: number; formatted: string }) =>
                    h('span', { 'data-remaining': remaining }, formatted),
            },
        })
        const remaining = SECOND_MS - 1
        await wrapper.setProps({ value: NOW + remaining, format: 'ss [SSS]' })
        expect(wrapper.text()).toBe('01 SSS')
        expect(wrapper.get('[data-remaining]').attributes('data-remaining')).toBe(String(remaining))

        const elapsed = 100
        onChange.mockClear()
        await vi.advanceTimersByTimeAsync(elapsed)
        expect(onChange).not.toHaveBeenCalled()
        await wrapper.setProps({ format: 'ss.SSS' })
        expect(wrapper.text()).toBe('00.899')
        const millisecondRefresh = 33
        await vi.advanceTimersByTimeAsync(millisecondRefresh)
        const current = remaining - elapsed - millisecondRefresh
        expect(wrapper.get('[data-remaining]').attributes('data-remaining')).toBe(String(current))
        await wrapper.setProps({ format: 'ss' })
        expect(wrapper.text()).toBe('01')

        wrapper.unmount()
        onChange.mockClear()
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(onChange).not.toHaveBeenCalled()
        expect(onFinish).not.toHaveBeenCalled()
    })

    it('formats only complete seconds through the standalone formatter', () => {
        expect(formatCountdown(SECOND_MS - 1)).toBe('00:00:00')
    })

    it('recovers immediately without drift after sleep or background wake-up', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const target = now + 60000 // 60 seconds
        const wrapper = mount(Countdown, {
            props: { value: target },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.text()).toContain('00:01:00')

        // Simulate tab sleeping in background for 35 seconds
        vi.advanceTimersByTime(35000)
        await wrapper.vm.$nextTick()

        // Absolute difference is 60 - 35 = 25 seconds
        expect(wrapper.text()).toContain('00:00:25')
    })

    it('emits finish event exactly once when reaching zero', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const target = now + 2000
        const wrapper = mount(Countdown, {
            props: { value: target },
        })

        expect(wrapper.emitted('finish')).toBeUndefined()

        vi.advanceTimersByTime(2000)
        await wrapper.vm.$nextTick()

        expect(wrapper.emitted('finish')).toHaveLength(1)
        expect(wrapper.text()).toContain('00:00:00')

        // Advance further into the future: finish must NOT be emitted again
        vi.advanceTimersByTime(5000)
        await wrapper.vm.$nextTick()

        expect(wrapper.emitted('finish')).toHaveLength(1)
    })

    it('restarts a new cycle when value changes to a new target', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const target1 = now + 1000
        const wrapper = mount(Countdown, {
            props: { value: target1 },
        })

        vi.advanceTimersByTime(1000)
        await wrapper.vm.$nextTick()
        expect(wrapper.emitted('finish')).toHaveLength(1)

        // Set a new target 10 seconds into the future
        const target2 = now + 11000
        await wrapper.setProps({ value: target2 })
        await wrapper.vm.$nextTick()

        expect(wrapper.text()).toContain('00:00:10')

        vi.advanceTimersByTime(10000)
        await wrapper.vm.$nextTick()

        // finish event has now been emitted twice (once for each cycle)
        expect(wrapper.emitted('finish')).toHaveLength(2)
    })

    it('immediately emits finish if target is already in the past on mount', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const pastTarget = now - 5000
        const wrapper = mount(Countdown, {
            props: { value: pastTarget },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.emitted('finish')).toHaveLength(1)
        expect(wrapper.text()).toContain('00:00:00')
    })

    it('同时更改目标和格式只调度一次读数更新', async () => {
        vi.setSystemTime(NOW)
        const wrapper = mount(Countdown, { props: { value: NOW + HOUR_MS } })
        const duration = MINUTE_MS + SECOND_MS
        await wrapper.setProps({ value: NOW + duration, format: 'mm:ss' })
        expect(wrapper.text()).toBe('01:01')
        expect(wrapper.emitted('change')).toEqual([[duration]])
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(wrapper.emitted('change')).toEqual([[duration], [MINUTE_MS]])
        await wrapper.setProps({ value: null, format: 'ss.SSS' })
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(wrapper.emitted('change')).toHaveLength(2)
        expect(wrapper.emitted('finish')).toBeUndefined()
        wrapper.unmount()
    })

    it('在静默计时区域旁保留一个可以重复使用的完成通知', async () => {
        vi.setSystemTime(NOW)
        const wrapper = mount(Countdown, { props: { value: NOW + SECOND_MS } })
        const status = wrapper.get('[role="status"]')
        expect(status.text()).toBe('')
        expect(status.attributes('aria-live')).toBe('polite')
        expect(wrapper.get('[role="timer"]').attributes('aria-live')).toBe('off')
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(wrapper.get('[role="status"]').element).toBe(status.element)
        expect(status.text()).toBe('倒计时已结束')
        expect(wrapper.findAll('[aria-live="polite"]')).toHaveLength(1)

        await wrapper.setProps({ value: NOW + 2 * SECOND_MS })
        expect(status.text()).toBe('')
        await vi.advanceTimersByTimeAsync(SECOND_MS)
        expect(wrapper.get('[role="status"]').element).toBe(status.element)
        expect(status.text()).toBe('倒计时已结束')
        expect(wrapper.emitted('finish')).toHaveLength(2)
        wrapper.unmount()
    })

    it('respects locale for completion status announcement', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const Parent = defineComponent({
            setup() {
                provideLocale(en)
                return () => h(Countdown, { value: now })
            },
        })
        const wrapper = mount(Parent)
        await wrapper.vm.$nextTick()

        const statusEl = wrapper.find('[role="status"]')
        expect(statusEl.exists()).toBe(true)
        expect(statusEl.text()).toBe('Countdown finished')
    })

    it('clears timer on component unmount to prevent leaks', () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')
        const wrapper = mount(Countdown, {
            props: { value: now + 5000 },
        })

        wrapper.unmount()
        expect(clearTimeoutSpy).toHaveBeenCalled()
    })

    it('renders title, prefix, and suffix and prioritizes slots', () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const wrapper = mount(Countdown, {
            props: {
                value: now + 5000,
                title: 'Sale Ends In',
                prefix: '⏰',
                suffix: 'left',
            },
            slots: {
                title: 'Custom Title Slot',
            },
        })

        expect(wrapper.text()).toContain('Custom Title Slot')
        expect(wrapper.text()).not.toContain('Sale Ends In')
        expect(wrapper.text()).toContain('⏰')
        expect(wrapper.text()).toContain('left')
    })

    it('handles invalid or null value gracefully without timer scheduling', () => {
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
        const wrapper = mount(Countdown, {
            props: { value: null },
        })

        expect(wrapper.text()).toContain('-')
        // No timer scheduled for invalid value
        expect(setTimeoutSpy).not.toHaveBeenCalled()
    })

    it('supports custom default slot for custom time units rendering', async () => {
        const now = 1700000000000
        vi.setSystemTime(now)

        const wrapper = mount(Countdown, {
            props: { value: now + 10000 },
            slots: {
                default: (slotProps: { remaining: number; formatted: string }) =>
                    h('div', { class: 'custom-clock' }, `REMAINING:${slotProps.formatted}`),
            },
        })
        await wrapper.vm.$nextTick()

        expect(wrapper.find('.custom-clock').text()).toBe('REMAINING:00:00:10')
    })
})
