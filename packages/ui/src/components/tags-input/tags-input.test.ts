import { mount } from '@vue/test-utils'
import TagsInput from './TagsInput.vue'
import TagsInputInput from './TagsInputInput.vue'
import TagsInputItem from './TagsInputItem.vue'
import TagsInputItemText from './TagsInputItemText.vue'
import TagsInputItemDelete from './TagsInputItemDelete.vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'

const primitiveStub = {
    template: '<div><slot /></div>',
}

const buttonStub = {
    props: ['type', 'ariaLabel'],
    template: '<button :type="type" :aria-label="ariaLabel"><slot /></button>',
}

describe('TagsInput', () => {
    it('renders with default classes', () => {
        const wrapper = mount(TagsInput, {
            global: { stubs: { TagsInputRoot: primitiveStub } },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('flex')
        expect(classes).toContain('flex-wrap')
        expect(classes).toContain('gap-2')
        expect(classes).toContain('items-center')
        expect(classes).toContain('p-2')
        expect(classes).toContain('min-h-11')
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('bg-brutal-bg')
        expect(classes).toContain('rounded-brutal')
        expect(classes).toContain('shadow-brutal')
        expect(classes).toContain('transition-all')
    })

    it('renders slot content', () => {
        const wrapper = mount(TagsInput, {
            slots: { default: 'Tag content here' },
            global: { stubs: { TagsInputRoot: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Tag content here')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TagsInput, {
            props: { class: 'custom-root' },
            global: { stubs: { TagsInputRoot: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-root')
    })

    it('provides default aria-label from locale', () => {
        const wrapper = mount(TagsInput, {
            global: { stubs: { TagsInputRoot: primitiveStub } },
        })
        expect(wrapper.attributes('aria-label')).toBe('标签输入')
    })

    it('uses custom ariaLabel when provided', () => {
        const wrapper = mount(TagsInput, {
            props: { ariaLabel: '添加标签' },
            global: { stubs: { TagsInputRoot: primitiveStub } },
        })
        expect(wrapper.attributes('aria-label')).toBe('添加标签')
    })
})

describe('TagsInputInput', () => {
    it('renders with default classes', () => {
        const wrapper = mount(TagsInputInput, {
            global: { stubs: { TagsInputInput: primitiveStub } },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('flex-auto')
        expect(classes).toContain('min-w-0')
        expect(classes).toContain('bg-transparent')
        expect(classes).toContain('px-2')
        expect(classes).toContain('text-sm')
        expect(classes).toContain('font-bold')
        expect(classes).toContain('focus:outline-none')
        expect(classes).toContain('disabled:cursor-not-allowed')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TagsInputInput, {
            props: { class: 'custom-input' },
            global: { stubs: { TagsInputInput: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-input')
    })
})

describe('TagsInputItem', () => {
    it('renders with default variant (primary) classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('flex')
        expect(classes).toContain('items-center')
        expect(classes).toContain('gap-1.5')
        expect(classes).toContain('ps-4')
        expect(classes).toContain('pe-2.5')
        expect(classes).toContain('py-1')
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('font-black')
        expect(classes).toContain('text-sm')
        expect(classes).toContain('rounded-brutal')
        expect(classes).toContain('shadow-brutal-sm')
        expect(classes).toContain('transition-all')
        expect(classes).toContain('bg-brutal-primary')
        expect(classes).toContain('text-brutal-primary-foreground')
    })

    it('applies default variant classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', variant: 'default' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('bg-brutal-bg')
        expect(classes).toContain('text-brutal-fg')
    })

    it('applies primary variant classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', variant: 'primary' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('bg-brutal-primary')
    })

    it('applies secondary variant classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', variant: 'secondary' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('bg-brutal-secondary')
    })

    it('applies accent variant classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', variant: 'accent' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('bg-brutal-accent')
    })

    it('applies danger variant classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', variant: 'danger' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('bg-brutal-destructive')
    })

    it('applies success variant classes', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', variant: 'success' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('bg-brutal-success')
    })

    it('renders slot content', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1' },
            slots: { default: 'Tag label' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Tag label')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'tag1', class: 'custom-item' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-item')
    })
})

describe('TagsInputItemText', () => {
    it('renders with default classes', () => {
        const wrapper = mount(TagsInputItemText, {
            global: { stubs: { TagsInputItemText: primitiveStub } },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('text-xs')
        expect(classes).toContain('font-black')
        expect(classes).toContain('uppercase')
        expect(classes).toContain('tracking-wide')
    })

    it('renders slot content', () => {
        const wrapper = mount(TagsInputItemText, {
            slots: { default: 'Hello Tag' },
            global: { stubs: { TagsInputItemText: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Hello Tag')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TagsInputItemText, {
            props: { class: 'custom-text' },
            global: { stubs: { TagsInputItemText: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-text')
    })
})

describe('TagsInputItemDelete', () => {
    it('renders with default classes and hover contrast', () => {
        const wrapper = mount(TagsInputItemDelete, {
            global: { stubs: { TagsInputItemDelete: buttonStub } },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('size-6')
        expect(classes).toContain('flex')
        expect(classes).toContain('items-center')
        expect(classes).toContain('justify-center')
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('bg-brutal-bg')
        expect(classes).toContain('text-brutal-fg')
        expect(classes).toContain('shadow-brutal-sm')
        expect(classes).toContain('transition-all')
        expect(classes).toContain('hover:bg-brutal-destructive')
        expect(classes).toContain('hover:text-brutal-destructive-foreground')
        expect(classes).toContain('cursor-pointer')
        expect(classes).toContain('rounded-brutal')
    })

    it('defaults type to "button" to prevent form submission', () => {
        const wrapper = mount(TagsInputItemDelete, {
            global: { stubs: { TagsInputItemDelete: buttonStub } },
        })
        expect(wrapper.attributes('type')).toBe('button')
    })

    it('allows overriding type', () => {
        const wrapper = mount(TagsInputItemDelete, {
            props: { type: 'submit' },
            global: { stubs: { TagsInputItemDelete: buttonStub } },
        })
        expect(wrapper.attributes('type')).toBe('submit')
    })

    it('renders default slot with X icon', () => {
        const wrapper = mount(TagsInputItemDelete, {
            global: { stubs: { TagsInputItemDelete: primitiveStub } },
        })
        expect(wrapper.find('svg').exists() || wrapper.findComponent({ name: 'X' }).exists()).toBe(true)
    })

    it('renders custom slot content', () => {
        const wrapper = mount(TagsInputItemDelete, {
            slots: { default: 'Remove' },
            global: { stubs: { TagsInputItemDelete: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Remove')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(TagsInputItemDelete, {
            props: { class: 'custom-delete' },
            global: { stubs: { TagsInputItemDelete: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-delete')
    })

    it('provides a default aria-label from locale on the delete button', () => {
        const wrapper = mount(TagsInputItemDelete, {
            global: { stubs: { TagsInputItemDelete: buttonStub } },
        })
        expect(wrapper.attributes('aria-label')).toBe('删除标签')
    })

    it('uses the en locale default aria-label when English locale is injected', () => {
        const wrapper = mount(TagsInputItemDelete, {
            global: {
                stubs: { TagsInputItemDelete: buttonStub },
                provide: { [LOCALE_INJECTION_KEY]: en },
            },
        })
        expect(wrapper.attributes('aria-label')).toBe('Delete tag')
    })

    it('allows overriding the aria-label', () => {
        const wrapper = mount(TagsInputItemDelete, {
            props: { ariaLabel: '移除标签' },
            global: { stubs: { TagsInputItemDelete: buttonStub } },
        })
        expect(wrapper.attributes('aria-label')).toBe('移除标签')
    })
})

describe('TagsInputItem 便签贴纸质感', () => {
    const primitiveStub = { template: '<div><slot /></div>' }

    it('奇偶交替微倾斜（便签贴纸感）', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'a' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        const classTokens = wrapper.classes()
        expect(classTokens.some(c => c.includes(':nth-child(odd)') && c.includes('-rotate-1'))).toBe(true)
        expect(classTokens.some(c => c.includes(':nth-child(even)') && c.includes('rotate-'))).toBe(true)
    })

    it('行首打孔圆点为伪元素装饰且容器可承载定位', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'a' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        const classTokens = wrapper.classes()
        expect(classTokens).toContain('relative')
        expect(classTokens).toContain('before:start-1')
        expect(classTokens.some(c => c.startsWith('before:absolute'))).toBe(true)
        expect(classTokens.some(c => c.startsWith('before:bg-brutal-bg'))).toBe(true)
    })

    it('悬停时以阴影突出标签', () => {
        const wrapper = mount(TagsInputItem, {
            props: { value: 'a' },
            global: { stubs: { TagsInputItem: primitiveStub } },
        })
        const classTokens = wrapper.classes()
        expect(classTokens).toContain('hover:shadow-brutal')
    })
})
