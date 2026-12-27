import { mount } from '@vue/test-utils'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import Card3D from './Card3D.vue'

const reduced = ref(false)
const FRAME_WIDTH = 240
const FRAME_HEIGHT = 160
const MAX_TILT = 16
const EDGE = { clientX: FRAME_WIDTH, clientY: 0 }

vi.mock('../../composables/useReducedMotion', () => ({
    useReducedMotion: () => reduced,
}))

afterEach(() => { reduced.value = false })

function mountTiltingCard() {
    const wrapper = mount(Card3D, { props: { maxRotation: MAX_TILT } })
    const frame = wrapper.get<HTMLElement>('[role="group"]')
    const surface = wrapper.get<HTMLElement>('[role="group"] > div:first-child')
    vi.spyOn(frame.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT))
    const point = async (type = 'pointermove', init: PointerEventInit = {}) => {
        frame.element.dispatchEvent(createPointerEvent(type, { ...EDGE, ...init }))
        await wrapper.vm.$nextTick()
    }
    return { wrapper, point, transform: () => surface.element.style.transform }
}

function createPointerEvent(type: string, props: PointerEventInit = {}): PointerEvent {
    return new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        isPrimary: true,
        pointerType: 'mouse',
        ...props,
    })
}

describe('Card3D', () => {
    it('renders with default variant classes', () => {
        const wrapper = mount(Card3D)
        const card = wrapper.find('[role="group"]').find('div')
        expect(card.classes()).toContain('border-3')
        expect(card.classes()).toContain('border-brutal')
        expect(card.classes()).toContain('rounded-brutal')
    })

    it('renders slot content', () => {
        const wrapper = mount(Card3D, {
            slots: { default: 'Hello 3D' },
        })
        expect(wrapper.text()).toContain('Hello 3D')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(Card3D, {
            props: { class: 'custom-class' },
        })
        expect(wrapper.classes()).toContain('custom-class')
    })

    it.each(['pointerleave', 'pointercancel'])('到达边缘时使用完整角度，%s 后恢复原位', async event => {
        const { point, transform } = mountTiltingCard()
        await point()
        const first = transform()
        expect(first).toContain(`rotateX(${MAX_TILT}deg) rotateY(${MAX_TILT}deg)`)
        await point()
        expect(transform()).toBe(first)
        await point(event)
        expect(transform()).toContain('rotateX(0deg) rotateY(0deg) scale(1)')
    })

    it('限制越过边缘的坐标，悬停期间应用新的偏转角度', async () => {
        const { point, transform, wrapper } = mountTiltingCard()
        await point('pointermove', { clientX: -FRAME_WIDTH, clientY: FRAME_HEIGHT })
        expect(transform()).toContain(`rotateX(-${MAX_TILT}deg) rotateY(-${MAX_TILT}deg)`)
        const limit = MAX_TILT / 2
        await wrapper.setProps({ maxRotation: limit })
        expect(transform()).toContain(`rotateX(-${limit}deg) rotateY(-${limit}deg)`)
    })

    it('触摸平移与辅助指针保留静止卡面', async () => {
        const { point, transform } = mountTiltingCard()
        const initial = transform()
        await point('pointermove', { pointerType: 'touch' })
        await point('pointermove', { isPrimary: false })
        expect(transform()).toBe(initial)
    })

    it('减少动态效果偏好生效时复位，恢复后再次悬停才偏转', async () => {
        const { point, transform, wrapper } = mountTiltingCard()
        await point()
        expect(transform()).toContain(`rotateX(${MAX_TILT}deg)`)
        reduced.value = true
        await point()
        expect(transform()).toBe('')
        reduced.value = false
        await wrapper.vm.$nextTick()
        expect(transform()).toContain('rotateX(0deg) rotateY(0deg)')
    })

    it('applies shadow variant classes', () => {
        const wrapper = mount(Card3D, {
            props: { shadow: 'lg' },
        })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).not.toContain('shadow-brutal-lg')
    })
})

describe('Card3D variant', () => {
    it('renders default variant with bg-brutal-bg', () => {
        const wrapper = mount(Card3D)
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).toContain('bg-brutal-bg')
        expect(card.classes()).toContain('text-brutal-fg')
    })

    it('renders primary variant', () => {
        const wrapper = mount(Card3D, { props: { variant: 'primary' } })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).toContain('bg-brutal-primary')
        expect(card.classes()).toContain('text-brutal-primary-foreground')
    })

    it('renders accent variant', () => {
        const wrapper = mount(Card3D, { props: { variant: 'accent' } })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).toContain('bg-brutal-accent')
        expect(card.classes()).toContain('text-brutal-accent-foreground')
    })

    it('renders muted variant', () => {
        const wrapper = mount(Card3D, { props: { variant: 'muted' } })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).toContain('bg-brutal-muted')
        expect(card.classes()).toContain('text-brutal-muted-foreground')
    })
})

describe('Card3D clickable', () => {
    it('does not add cursor-pointer by default', () => {
        const wrapper = mount(Card3D)
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).not.toContain('cursor-pointer')
    })

    it('adds cursor-pointer when clickable is true', () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.classes()).toContain('cursor-pointer')
    })

    it('emits click event when clickable and clicked with a real mouse click', async () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        // 真实鼠标 click 的 detail >= 1；detail 为 0 的 click 是键盘激活的合成事件
        await card.trigger('click', { detail: 1 })
        expect(wrapper.emitted('click')).toHaveLength(1)
    })

    it('emits click for programmatic .click() / AT-synthesized click (detail 0) without keyboard context', async () => {
        // detail 为 0 的 click 不必然是键盘激活：程序化 .click() 与辅助技术派发的
        // 合成 click detail 同为 0，无键盘 emit 前置时不应被吞掉
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        await card.trigger('click', { detail: 0 })
        expect(wrapper.emitted('click')).toHaveLength(1)
    })

    it('does not emit click when not clickable', async () => {
        const wrapper = mount(Card3D)
        const card = wrapper.find('[role="group"] > div:first-child')
        await card.trigger('click', { detail: 1 })
        expect(wrapper.emitted('click')).toBeUndefined()
    })

    it('does not emit click when disabled even if clickable', async () => {
        const wrapper = mount(Card3D, { props: { clickable: true, disabled: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        await card.trigger('click', { detail: 1 })
        expect(wrapper.emitted('click')).toBeUndefined()
    })

    it('uses slot content as accessible name by default (no aria-label override)', () => {
        const wrapper = mount(Card3D, {
            props: { clickable: true },
            slots: { default: 'Product card' },
        })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.attributes('aria-label')).toBeUndefined()
    })

    it.each([false, true])('将展开状态与说明关联到主操作，内含控件 %s', async (nested) => {
        const wrapper = mount(Card3D, {
            props: { clickable: true, ariaLabel: '日志' },
            attrs: { id: 'log-card', 'aria-expanded': 'false', 'aria-controls': 'log', 'aria-describedby': 'hint' },
            slots: { default: nested ? '<button>保存</button>' : '日志' },
        })
        if (nested) await vi.waitFor(() => expect(wrapper.find('[data-slot="card-primary-action"]').exists()).toBe(true))
        const action = wrapper.get('[role="button"]')
        expect(action.attributes('aria-expanded')).toBe('false')
        expect(action.attributes('aria-controls')).toBe('log')
        expect(action.attributes('aria-describedby')).toBe('hint')
        expect(wrapper.attributes('aria-expanded')).toBeUndefined()
        expect(wrapper.attributes('id')).toBe('log-card')
        await wrapper.setProps({ 'aria-expanded': true })
        expect(action.attributes('aria-expanded')).toBe('true')
    })

    it('uses ariaLabel prop as the accessible name when provided', () => {
        const wrapper = mount(Card3D, {
            props: { clickable: true, ariaLabel: '展开详情' },
            slots: { default: 'Product card' },
        })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.attributes('aria-label')).toBe('展开详情')
    })

    it('adds button role and tabindex when clickable', () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.attributes('role')).toBe('button')
        expect(card.attributes('tabindex')).toBe('0')
    })

    it('does not add button semantics when not clickable', () => {
        const wrapper = mount(Card3D)
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.attributes('role')).toBeUndefined()
        expect(card.attributes('tabindex')).toBeUndefined()
    })

    it('removes focusability and marks aria-disabled when disabled', () => {
        const wrapper = mount(Card3D, { props: { clickable: true, disabled: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        expect(card.attributes('role')).toBe('button')
        expect(card.attributes('tabindex')).toBe('-1')
        expect(card.attributes('aria-disabled')).toBe('true')
    })

    it('emits click on Enter keydown and Space keyup', async () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')

        await card.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('click')).toHaveLength(1)
        expect(wrapper.emitted('click')![0][0]).toBeInstanceOf(KeyboardEvent)

        // 空格激活移到 keyup（keydown 阶段仅阻止滚动）
        await card.trigger('keydown', { key: ' ' })
        expect(wrapper.emitted('click')).toHaveLength(1)

        await card.trigger('keyup', { key: ' ' })
        expect(wrapper.emitted('click')).toHaveLength(2)
    })

    it('does not double-emit when browser synthesizes a click after Enter keydown', async () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')

        await card.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('click')).toHaveLength(1)

        // 浏览器对 role="button" 合成 click（detail 恒为 0），不应重复 emit
        await card.trigger('click', { detail: 0 })
        expect(wrapper.emitted('click')).toHaveLength(1)
    })

    it('prevents default on repeated Enter keydown without re-emitting', () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')

        const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat: true })
        const preventDefaultSpy = vi.spyOn(event, 'preventDefault')
        card.element.dispatchEvent(event)

        expect(preventDefaultSpy).toHaveBeenCalled()
        expect(wrapper.emitted('click')).toBeUndefined()
    })

    it('prevents default on repeated Space keydown to avoid page scroll', () => {
        const wrapper = mount(Card3D, { props: { clickable: true } })
        const card = wrapper.find('[role="group"] > div:first-child')

        const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true, repeat: true })
        const preventDefaultSpy = vi.spyOn(event, 'preventDefault')
        card.element.dispatchEvent(event)

        expect(preventDefaultSpy).toHaveBeenCalled()
        expect(wrapper.emitted('click')).toBeUndefined()
    })

    it('does not emit click on keyboard when disabled', async () => {
        const wrapper = mount(Card3D, { props: { clickable: true, disabled: true } })
        const card = wrapper.find('[role="group"] > div:first-child')
        await card.trigger('keydown', { key: 'Enter' })
        await card.trigger('keyup', { key: ' ' })
        expect(wrapper.emitted('click')).toBeUndefined()
    })
})

describe('Card3D hover state reset', () => {
    it('禁用后清除指针位置，重新启用时保持居中', async () => {
        const { wrapper, point, transform } = mountTiltingCard()
        await point()
        expect(transform()).toContain(`rotateY(${MAX_TILT}deg)`)
        await wrapper.setProps({ disabled: true })
        await point()
        expect(transform()).toBe('')
        await wrapper.setProps({ disabled: false })
        expect(transform()).toContain('rotateX(0deg) rotateY(0deg)')
    })

    it('applies pointer-events-none to shadow layer', () => {
        const wrapper = mount(Card3D)
        const shadow = wrapper.find('[aria-hidden="true"]')
        expect(shadow.classes()).toContain('pointer-events-none')
    })
})
