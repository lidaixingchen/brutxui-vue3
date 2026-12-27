import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import Counter from './Counter.vue'

interface CounterExposed {
    play: () => void
    stop: () => void
}

function assertCounterExposed(vm: unknown): asserts vm is CounterExposed {
    expect(vm).toHaveProperty('play')
    expect(vm).toHaveProperty('stop')
}

function getDisplaySpan(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('[aria-live="polite"]')
}

describe('Counter', () => {
    const frameIntervalMs = 3000

    beforeEach(() => {
        let frame = 0
        vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
            const id = ++frame
            cb(id * frameIntervalMs)
            return id
        })
        vi.stubGlobal('cancelAnimationFrame', () => {})
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it.each([true, false])('开启减少动态效果时按播放状态显示读数（手动停止 %s）', async stopped => {
        const media = Object.assign(new EventTarget(), { matches: false })
        vi.stubGlobal('matchMedia', () => media)
        const cancelFrame = vi.fn()
        const frame = 1
        vi.stubGlobal('requestAnimationFrame', () => frame)
        vi.stubGlobal('cancelAnimationFrame', cancelFrame)
        const from = 18
        const to = 93
        const wrapper = mount(Counter, { props: { from, to, suffix: '%' } })
        try {
            assertCounterExposed(wrapper.vm)
            if (stopped) wrapper.vm.stop()
            media.dispatchEvent(Object.assign(new Event('change'), { matches: true }))
            await nextTick()
            const display = getDisplaySpan(wrapper)
            expect(display.text()).toBe(`${stopped ? from : to}%`)
            expect(cancelFrame).toHaveBeenCalledWith(frame)
            expect(wrapper.emitted('complete') ?? []).toHaveLength(stopped ? 0 : 1)
            wrapper.vm.play()
            await nextTick()
            expect(getDisplaySpan(wrapper).text()).toBe(`${to}%`)
            expect(wrapper.emitted('complete')).toHaveLength(stopped ? 1 : 2)
        } finally {
            wrapper.unmount()
        }
    })

    it('修改时长保持播放进度，播放时提供稳定的目标值，停止时保留当前读数', async () => {
        const duration = 1000
        const halfDuration = duration / 2
        const goal = 120
        let frame: FrameRequestCallback
        vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
            frame = next
            return 1
        })
        const now = vi.spyOn(performance, 'now').mockReturnValue(halfDuration)
        const wrapper = mount(Counter, { props: { to: goal, duration, suffix: '%', easing: 'linear' } })
        try {
            assertCounterExposed(wrapper.vm)
            frame!(0)
            frame!(halfDuration)
            await nextTick()
            const display = wrapper.get('[aria-live="off"]')
            expect(display.get('.sr-only').text()).toBe(`${goal}%`)
            expect(display.get('[aria-hidden="true"] .metric-reading').text()).toBe(`${goal / 2}%`)

            await wrapper.setProps({ duration: 0 })
            frame!(halfDuration)
            await nextTick()
            expect(display.get('.metric-reading').text()).toBe(`${goal / 2}%`)
            wrapper.vm.stop()
            await nextTick()
            expect(getDisplaySpan(wrapper).text()).toBe(`${goal / 2}%`)
            expect(wrapper.emitted('complete')).toBeUndefined()
        } finally {
            wrapper.unmount()
            now.mockRestore()
        }
    })

    it('renders with default size classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        const display = getDisplaySpan(wrapper)
        const classes = display.classes()
        expect(classes).toContain('inline-flex')
        expect(classes).toContain('items-baseline')
        expect(classes).toContain('tabular-nums')
        expect(classes).toContain('font-mono')
        expect(classes).toContain('font-bold')
        expect(classes).toContain('text-brutal-fg')
        expect(classes).toContain('text-4xl')
    })

    it('applies sm size variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 50, size: 'sm' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-2xl')
    })

    it('applies lg size variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 50, size: 'lg' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-6xl')
    })

    it('applies xl size variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 50, size: 'xl' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-8xl')
    })

    it('applies custom class', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, class: 'my-counter' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('my-counter')
    })

    it('renders title in container mode', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, title: 'Active Users' },
        })
        expect(wrapper.classes()).toContain('flex-col')
        expect(wrapper.text()).toContain('Active Users')
    })

    it('renders title slot in container mode', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
            slots: { title: '<span>Custom Title</span>' },
        })
        expect(wrapper.classes()).toContain('flex-col')
        expect(wrapper.text()).toContain('Custom Title')
    })

    it('applies card container styling when card prop is true', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, card: true },
        })
        expect(wrapper.classes()).toContain('border-3')
        expect(wrapper.classes()).toContain('border-brutal')
        expect(wrapper.classes()).toContain('shadow-brutal')
    })

    it('formats decimals with custom decimal separator', async () => {
        const wrapper = mount(Counter, {
            props: { to: 1234.56, decimals: 2, decimalSeparator: ',', separator: '.' },
        })
        await nextTick()
        expect(getDisplaySpan(wrapper).text()).toBe('1.234,56')
    })

    it('keeps custom decimal separator when thousands separator is disabled', async () => {
        const wrapper = mount(Counter, {
            props: { to: 1234.56, decimals: 2, separator: '', decimalSeparator: ',' },
        })
        await nextTick()
        expect(getDisplaySpan(wrapper).text()).toBe('1234,56')
    })

    it('does not expand special patterns in custom decimal separator', async () => {
        const wrapper = mount(Counter, {
            props: { to: 1234.56, decimals: 2, separator: '', decimalSeparator: '$&' },
        })
        await nextTick()
        expect(getDisplaySpan(wrapper).text()).toBe('1234$&56')
    })

    it.each([[-1, '2'], [2.5, '2.00'], [101, '2.' + '0'.repeat(100)]])('按可显示上限处理小数位 %i', (decimals, expected) => {
        const wrapper = mount(Counter, { props: { from: 2, to: 2, decimals, autoStart: false } })
        expect(getDisplaySpan(wrapper).text()).toBe(expected)
    })

    it('shows prefix in display', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, prefix: '$' },
        })
        expect(wrapper.text()).toContain('$')
    })

    it('shows suffix in display', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, suffix: '%' },
        })
        expect(wrapper.text()).toContain('%')
    })

    it('has aria-live="polite"', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        expect(getDisplaySpan(wrapper).attributes('aria-live')).toBe('polite')
    })

    it('读数区域按完整数值播报', async () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        await nextTick()
        expect(getDisplaySpan(wrapper).attributes('aria-atomic')).toBe('true')
        expect(getDisplaySpan(wrapper).text()).toBe('100')
    })

    it('renders as span element', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        expect(wrapper.element.tagName).toBe('SPAN')
    })

    it('mounts when ResizeObserver is unavailable', async () => {
        vi.stubGlobal('ResizeObserver', undefined)
        expect(() => {
            mount(Counter, {
                props: { to: 100 },
            })
        }).not.toThrow()
        await nextTick()
    })

    it('exposes play and stop methods', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        assertCounterExposed(wrapper.vm)
        const vm = wrapper.vm
        expect(typeof vm.play).toBe('function')
        expect(typeof vm.stop).toBe('function')
    })

    it('applies default variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-brutal-fg')
    })

    it('applies primary variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, variant: 'primary' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-[color-mix(in_srgb,var(--brutal-primary)_var(--brutal-counter-color-weight),var(--brutal-fg))]')
    })

    it('applies accent variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, variant: 'accent' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-[color-mix(in_srgb,var(--brutal-accent)_var(--brutal-counter-color-weight),var(--brutal-fg))]')
    })

    it('applies success variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, variant: 'success' },
        })
        expect(getDisplaySpan(wrapper).classes()).toContain('text-[color-mix(in_srgb,var(--brutal-success)_var(--brutal-counter-color-weight),var(--brutal-fg))]')
    })

    it('applies danger variant classes', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, variant: 'danger' },
        })
        const classes = getDisplaySpan(wrapper).classes()
        expect(classes).toContain('[--brutal-destructive-text-color-weight:35%]')
        expect(classes).toContain('text-[color-mix(in_srgb,var(--brutal-destructive)_var(--brutal-destructive-text-color-weight),var(--brutal-fg))]')
    })
})
