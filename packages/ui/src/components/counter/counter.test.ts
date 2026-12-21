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
    let rafCallCount: number

    beforeEach(() => {
        rafCallCount = 0
        vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
            rafCallCount++
            cb(rafCallCount === 1 ? 0 : 3000)
            return rafCallCount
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
            expect(display.attributes('aria-label')).toBe(`${stopped ? from : to}%`)
            expect(cancelFrame).toHaveBeenCalledWith(frame)
            expect(wrapper.emitted('complete') ?? []).toHaveLength(stopped ? 0 : 1)
            wrapper.vm.play()
            await nextTick()
            expect(getDisplaySpan(wrapper).attributes('aria-label')).toBe(`${to}%`)
            expect(wrapper.emitted('complete')).toHaveLength(stopped ? 1 : 2)
        } finally {
            wrapper.unmount()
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
        expect(classes).toContain('font-black')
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
        expect(wrapper.element.tagName).toBe('DIV')
        expect(wrapper.text()).toContain('Active Users')
    })

    it('renders title slot in container mode', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
            slots: { title: '<span>Custom Title</span>' },
        })
        expect(wrapper.element.tagName).toBe('DIV')
        expect(wrapper.text()).toContain('Custom Title')
    })

    it('applies card container styling when card prop is true', () => {
        const wrapper = mount(Counter, {
            props: { to: 100, card: true },
        })
        expect(wrapper.classes()).toContain('border-2')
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

    it('has aria-label attribute', () => {
        const wrapper = mount(Counter, {
            props: { to: 100 },
        })
        expect(getDisplaySpan(wrapper).attributes('aria-label')).toBeTruthy()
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
        expect(getDisplaySpan(wrapper).classes()).toContain('text-brutal-accent')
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
