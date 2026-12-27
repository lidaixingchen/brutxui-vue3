import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import TypewriterText from './TypewriterText.vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

let wrapper: ReturnType<typeof mount> | null = null

beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', undefined)
    vi.useFakeTimers()
})

function visibleText() {
    const layer = wrapper?.element.querySelector('[aria-hidden="true"]')
    return layer ? layer.firstChild?.textContent : wrapper?.get('[aria-live]').text()
}

afterEach(() => {
    if (wrapper) {
        wrapper.unmount()
        wrapper = null
    }
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.textContent = ''
})

describe('TypewriterText', () => {
    it('一次显示完整的复合表情、旗帜和带重音的字符', async () => {
        const characters = ['👩🏽‍💻', '🇨🇳', 'e\u0301']
        const speed = 120
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: characters.join(''), speed },
        })
        await wrapper.vm.$nextTick()
        for (const index of characters.keys()) {
            expect(visibleText()).toBe(characters.slice(0, index + 1).join(''))
            await vi.advanceTimersByTimeAsync(speed)
        }
        expect(wrapper.emitted('complete')).toHaveLength(1)
    })

    it('renders with text prop', () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Hello World' },
        })
        expect(wrapper.exists()).toBe(true)
    })

    it('applies custom class', () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test', class: 'custom-typewriter' },
        })
        expect(wrapper.classes()).toContain('custom-typewriter')
    })

    it('starts typing on mount', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Hi', speed: 10 },
        })
        // After a short delay, some text should appear
        await vi.advanceTimersByTimeAsync(50)
        expect(visibleText()).toContain('H')
    })

    it('emits start when typing begins', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'AB', speed: 10 },
        })
        await vi.advanceTimersByTimeAsync(5)
        expect(wrapper.emitted('start')).toBeTruthy()
    })

    it('emits complete when typing finishes', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'AB', speed: 10 },
        })
        await vi.advanceTimersByTimeAsync(100)
        expect(wrapper.emitted('complete')).toBeTruthy()
    })

    it('shows cursor by default', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test', speed: 1000 },
        })
        await nextTick()
        const cursor = wrapper.find('.animate-blink')
        expect(cursor.exists()).toBe(true)
    })

    it('hides cursor when cursor prop is false', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test', cursor: false, speed: 1000 },
        })
        await nextTick()
        const cursor = wrapper.find('.animate-blink')
        expect(cursor.exists()).toBe(false)
    })

    it('applies size variant', () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test', size: 'lg' },
        })
        expect(wrapper.classes()).toContain('text-lg')
    })

    it('applies weight variant', () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test', weight: 'bold' },
        })
        expect(wrapper.classes()).toContain('font-bold')
    })

    it('has aria-live attribute for accessibility', () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test' },
        })
        const full = wrapper.get('[aria-live="polite"]')
        expect(full.attributes('aria-atomic')).toBe('true')
        expect(full.text()).toBe('Test')
    })

    it('restarts animation when text prop changes', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Hello', speed: 10 },
        })
        await vi.advanceTimersByTimeAsync(50)
        await wrapper.setProps({ text: 'World' })
        await vi.advanceTimersByTimeAsync(50)
        expect(visibleText()).toContain('W')
    })

    it('respects delay prop', async () => {
        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Test', speed: 10, delay: 100 },
        })
        await nextTick()
        expect(visibleText()).not.toContain('T')
        // After delay + some typing time
        await vi.advanceTimersByTimeAsync(200)
        expect(visibleText()).toContain('T')
    })

    it('displays full text immediately when prefersReducedMotion', async () => {
        vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query) => ({
            matches: query === '(prefers-reduced-motion: reduce)',
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })))

        wrapper = mount(TypewriterText, {
            ...localeProvide,
            props: { text: 'Reduced Motion Test', delay: 500, loop: true },
        })

        // Text should appear immediately
        await vi.advanceTimersByTimeAsync(50)
        expect(visibleText()).toContain('Reduced Motion Test')

        // Both start and complete should be emitted
        expect(wrapper.emitted('start')).toBeTruthy()
        expect(wrapper.emitted('complete')).toBeTruthy()

        await vi.advanceTimersByTimeAsync(1000)
        expect(wrapper.emitted('complete')).toHaveLength(1)
        expect(wrapper.find('.animate-blink').exists()).toBe(false)
    })

    it('动画图层保留组合字符，暂停和恢复保持当前前缀与完整语义', async () => {
        const text = '图👩🏽‍💻册'
        const speed = 80
        wrapper = mount(TypewriterText, { props: { text, speed } })
        await nextTick()
        const full = wrapper.get('[aria-live]')
        expect(full.text()).toBe(text)
        expect(visibleText()).toBe('图')
        await wrapper.setProps({ paused: true })
        await vi.advanceTimersByTimeAsync(speed * 5)
        expect(visibleText()).toBe('图')
        await wrapper.setProps({ paused: false })
        await vi.advanceTimersByTimeAsync(speed)
        expect(visibleText()).toBe('图👩🏽‍💻')
        expect(full.text()).toBe(text)
        await vi.advanceTimersByTimeAsync(speed)
        expect(visibleText()).toBe(text)
        expect(wrapper.emitted('start')).toHaveLength(1)
        expect(wrapper.emitted('complete')).toHaveLength(1)
    })

    it('轮间关闭循环会取消下一轮，恢复循环后允许清空', async () => {
        const speed = 50
        const delay = 200
        wrapper = mount(TypewriterText, { props: { text: '印刷', speed, delay, loop: true } })
        await nextTick()
        await vi.advanceTimersByTimeAsync(delay + speed)
        expect(wrapper.emitted('complete')).toHaveLength(1)
        await wrapper.setProps({ loop: false })
        await vi.advanceTimersByTimeAsync(delay * 2)
        expect(wrapper.emitted('start')).toHaveLength(1)
        await wrapper.setProps({ loop: true })
        await vi.advanceTimersByTimeAsync(delay)
        expect(wrapper.emitted('start')).toHaveLength(2)
        await wrapper.setProps({ text: '' })
        await vi.advanceTimersByTimeAsync(delay * 2)
        expect(wrapper.emitted('start')).toHaveLength(2)
        expect(wrapper.emitted('complete')).toHaveLength(1)
        expect(wrapper.text()).toBe('')
    })

    it('循环单个组合字符时每轮只触发一对事件', async () => {
        const speed = 100
        wrapper = mount(TypewriterText, { props: { text: '👩🏽‍💻', speed, loop: true } })
        await nextTick()
        await vi.advanceTimersByTimeAsync(speed * 3)
        expect(wrapper.emitted('start')).toHaveLength(4)
        expect(wrapper.emitted('complete')).toHaveLength(4)
        await wrapper.setProps({ loop: false })
        await vi.advanceTimersByTimeAsync(speed * 3)
        expect(wrapper.emitted('start')).toHaveLength(4)
    })

    it.each([0, -1, NaN, Infinity])('速度为 %s 时直接展示完整内容并结束', async speed => {
        wrapper = mount(TypewriterText, { props: { text: '快速排版', speed, loop: true } })
        await nextTick()
        await vi.advanceTimersByTimeAsync(500)
        expect(wrapper.text()).toBe('快速排版')
        expect(wrapper.emitted('start')).toHaveLength(1)
        expect(wrapper.emitted('complete')).toHaveLength(1)
    })
})
