import { mount } from '@vue/test-utils'
import { brutalDestructiveTextClasses, brutalSuccessTextClasses } from '@/lib/semantic-text-variants'
import Label from './Label.vue'

describe('Label', () => {
    it('renders with default props', () => {
        const wrapper = mount(Label, { attachTo: document.body })
        const classes = wrapper.classes()
        expect(classes).toContain('text-sm')
        expect(classes).toContain('font-bold')
        expect(classes).toContain('tracking-wide')
        expect(classes).toContain('leading-snug')
    })

    it('renders slot content', () => {
        const wrapper = mount(Label, {
            slots: { default: 'Username' },
            attachTo: document.body,
        })
        expect(wrapper.text()).toBe('Username')
    })

    it('关联标签提供稳定 ID，并保留调用方设置的 ID', async () => {
        const label = mount(Label, { props: { for: 'name' } })
        const id = label.attributes('id')
        expect(id).toBeTruthy()
        await label.setProps({ for: 'other' })
        expect(label.attributes('id')).toBe(id)
        label.unmount()
        const custom = mount(Label, { props: { for: 'name' }, attrs: { id: 'name-caption' } })
        expect(custom.attributes('id')).toBe('name-caption')
        custom.unmount()
    })

    it('renders a label element', () => {
        const wrapper = mount(Label, { attachTo: document.body })
        expect(wrapper.element.tagName).toBe('LABEL')
    })

    it('applies default variant classes', () => {
        const wrapper = mount(Label, { attachTo: document.body })
        expect(wrapper.classes()).toContain('text-brutal-fg')
    })

    it('applies error variant classes', () => {
        const wrapper = mount(Label, {
            props: { variant: 'error' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(brutalDestructiveTextClasses.split(' ')))
    })

    it('applies success variant classes', () => {
        const wrapper = mount(Label, {
            props: { variant: 'success' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toEqual(expect.arrayContaining(brutalSuccessTextClasses.split(' ')))
    })

    it('applies muted variant classes', () => {
        const wrapper = mount(Label, {
            props: { variant: 'muted' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toContain('text-brutal-muted-foreground')
    })

    it('applies custom class', () => {
        const wrapper = mount(Label, {
            props: { class: 'my-label' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toContain('my-label')
    })

    it('passes for attribute', () => {
        const wrapper = mount(Label, {
            props: { for: 'input-field' },
            attachTo: document.body,
        })
        expect(wrapper.attributes('for')).toBe('input-field')
    })

    it('exposes an explicit disabled state', () => {
        const wrapper = mount(Label, {
            props: { disabled: true },
            attachTo: document.body,
        })
        expect(wrapper.attributes('aria-disabled')).toBe('true')
    })

    it('applies default size classes', () => {
        const wrapper = mount(Label, { attachTo: document.body })
        expect(wrapper.classes()).toContain('text-sm')
    })

    it('applies sm size classes', () => {
        const wrapper = mount(Label, {
            props: { size: 'sm' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toContain('text-xs')
    })

    it('applies lg size classes', () => {
        const wrapper = mount(Label, {
            props: { size: 'lg' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toContain('text-base')
    })

    it('does not render required indicator by default', () => {
        const wrapper = mount(Label, { attachTo: document.body })
        expect(wrapper.find('[data-slot="label-required"]').exists()).toBe(false)
    })

    it('renders required indicator when required is true', () => {
        const wrapper = mount(Label, {
            props: { required: true },
            attachTo: document.body,
        })
        const indicator = wrapper.find('[data-slot="label-required"]')
        expect(indicator.exists()).toBe(true)
        expect(indicator.element.tagName.toLowerCase()).toBe('svg')
        expect(wrapper.text()).toBe('')
        expect(indicator.classes()).toEqual(expect.arrayContaining(brutalDestructiveTextClasses.split(' ')))
    })

    it('marks required indicator as aria-hidden', () => {
        const wrapper = mount(Label, {
            props: { required: true },
            attachTo: document.body,
        })
        expect(wrapper.find('[data-slot="label-required"]').attributes('aria-hidden')).toBe('true')
    })

    // WAI-ARIA：label 角色不支持 aria-required（读屏忽略），必填语义由关联控件承担，
    // 组件仅渲染视觉星号；required 为 true 时也不应在 label 上设置该属性
    it('does not set aria-required even when required is true', () => {
        const wrapper = mount(Label, {
            props: { required: true },
            attachTo: document.body,
        })
        expect(wrapper.attributes('aria-required')).toBeUndefined()
    })

    it('does not set aria-required by default', () => {
        const wrapper = mount(Label, { attachTo: document.body })
        expect(wrapper.attributes('aria-required')).toBeUndefined()
    })
})
