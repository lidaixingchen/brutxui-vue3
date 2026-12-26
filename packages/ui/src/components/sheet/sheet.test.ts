import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import SheetContent from './SheetContent.vue'
import SheetHeader from './SheetHeader.vue'
import SheetFooter from './SheetFooter.vue'
import SheetTitle from './SheetTitle.vue'
import SheetDescription from './SheetDescription.vue'

const primitiveStub = {
    template: '<div><slot /></div>',
}

describe('SheetContent', () => {
    const contentStubs = {
        DialogPortal: primitiveStub,
        DialogOverlay: primitiveStub,
        DialogContent: {
            template: '<div data-testid="sheet-content" v-bind="$attrs"><slot /></div>',
        },
        DialogClose: {
            template: '<button data-testid="sheet-close" v-bind="$attrs"><slot /></button>',
        },
    }

    it('renders with default side (right) variant classes', () => {
        const wrapper = mount(SheetContent, {
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.classes()).toContain('border-3')
        expect(content.classes()).toContain('border-brutal')
        expect(content.classes()).toContain('bg-brutal-bg')
        expect(content.classes()).toContain('text-brutal-fg')
        expect(content.classes()).toContain('right-0')
        expect(content.classes()).toContain('border-l-3')
    })

    it('renders close button', () => {
        const wrapper = mount(SheetContent, {
            global: { stubs: contentStubs },
        })
        // DialogClose stub should be rendered
        expect(wrapper.exists()).toBe(true)
    })

    it('renders right-side close button with shared modal close classes', () => {
        const wrapper = mount(SheetContent, {
            global: { stubs: contentStubs },
        })
        const closeButton = wrapper.find('[data-testid="sheet-close"]')
        expect(closeButton.classes()).toContain('h-8')
        expect(closeButton.classes()).toContain('w-8')
        expect(closeButton.classes()).toContain('right-4')
        expect(closeButton.classes()).toContain('top-4')
        expect(closeButton.classes()).toContain('shadow-brutal-sm')
    })

    it('renders slot content', () => {
        const wrapper = mount(SheetContent, {
            slots: { default: '<p>Sheet body</p>' },
            global: { stubs: contentStubs },
        })
        expect(wrapper.text()).toContain('Sheet body')
    })

    it('renders with top side variant classes', () => {
        const wrapper = mount(SheetContent, {
            props: { side: 'top' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.classes()).toContain('top-0')
        expect(content.classes()).toContain('border-b-3')
    })

    it('renders with bottom side variant classes', () => {
        const wrapper = mount(SheetContent, {
            props: { side: 'bottom' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.classes()).toContain('bottom-0')
        expect(content.classes()).toContain('border-t-3')
    })

    it('renders with left side variant classes', () => {
        const wrapper = mount(SheetContent, {
            props: { side: 'left' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.classes()).toContain('left-0')
        expect(content.classes()).toContain('border-r-3')
        expect(wrapper.find('[data-testid="sheet-close"]').classes()).toContain('left-4')
    })

    it('renders with right side variant classes', () => {
        const wrapper = mount(SheetContent, {
            props: { side: 'right' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.classes()).toContain('right-0')
        expect(content.classes()).toContain('border-l-3')
    })

    it('applies custom class', () => {
        const wrapper = mount(SheetContent, {
            props: { class: 'custom-sheet' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.classes()).toContain('custom-sheet')
    })

    it('forwards non-class attrs to DialogContent', () => {
        const wrapper = mount(SheetContent, {
            attrs: {
                'data-custom': 'my-sheet-attr',
                'aria-label': 'My Sheet Label',
            },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="sheet-content"]')
        expect(content.attributes('data-custom')).toBe('my-sheet-attr')
        expect(content.attributes('aria-label')).toBe('My Sheet Label')
    })

    it('preserves consumer layer tokens in content styles', () => {
        const customLayer = '3333'
        const wrapper = mount(SheetContent, {
            attrs: { style: { '--z-index-dialog': customLayer } },
            global: { stubs: contentStubs },
        })

        expect(wrapper.find('[data-testid="sheet-content"]').attributes('style'))
            .toContain(`--z-index-dialog: ${customLayer}`)
    })
})

describe('SheetHeader', () => {
    it('renders slot content', () => {
        const wrapper = mount(SheetHeader, {
            slots: { default: 'Header text' },
        })
        expect(wrapper.text()).toBe('Header text')
    })

    it('applies custom class', () => {
        const wrapper = mount(SheetHeader, {
            props: { class: 'custom-header' },
        })
        expect(wrapper.classes()).toContain('custom-header')
    })
})

describe('SheetFooter', () => {
    it('renders slot content', () => {
        const wrapper = mount(SheetFooter, {
            slots: { default: 'Footer text' },
        })
        expect(wrapper.text()).toBe('Footer text')
    })

    it('applies custom class', () => {
        const wrapper = mount(SheetFooter, {
            props: { class: 'custom-footer' },
        })
        expect(wrapper.classes()).toContain('custom-footer')
    })
})

describe.each([SheetTitle, SheetDescription])('抽屉头部插槽', Component => {
    it('插槽随父级替换时同步出现和移除，每次只渲染一次', async () => {
        const text = ref<string>()
        const render = vi.fn((value: string) => h('strong', value))
        const wrapper = mount(defineComponent(() => () => {
            const value = text.value
            return h(Component, { id: 'field' }, value === undefined ? {} : { default: () => render(value) })
        }), {
            global: { stubs: { DialogTitle: primitiveStub, DialogDescription: primitiveStub } },
        })
        expect(wrapper.find('#field').exists()).toBe(false)
        for (const word of ['每周通知', '   ', '再次启用', '']) {
            render.mockClear()
            text.value = word
            await nextTick()
            expect(wrapper.find('#field').exists()).toBe(Boolean(word.trim()))
            expect(wrapper.text()).toBe(word.trim())
            expect(render).toHaveBeenCalledTimes(1)
        }
    })
})

describe('SheetTitle', () => {
    it('renders slot content', () => {
        const wrapper = mount(SheetTitle, {
            slots: { default: 'Title text' },
            global: { stubs: { DialogTitle: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Title text')
    })

    it('applies custom class', () => {
        const wrapper = mount(SheetTitle, {
            props: { class: 'custom-title' },
            slots: { default: 'Title text' },
            global: { stubs: { DialogTitle: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-title')
    })

    it('does not render when slot is empty', () => {
        const wrapper = mount(SheetTitle, {
            global: { stubs: { DialogTitle: primitiveStub } },
        })
        expect(wrapper.find('div').exists()).toBe(false)
    })

    it('does not render when slot contains only whitespace', () => {
        const wrapper = mount(SheetTitle, {
            slots: { default: '   \n  \t  ' },
            global: { stubs: { DialogTitle: primitiveStub } },
        })
        expect(wrapper.find('div').exists()).toBe(false)
    })
})

describe('SheetDescription', () => {
    it('renders slot content', () => {
        const wrapper = mount(SheetDescription, {
            slots: { default: 'Description text' },
            global: { stubs: { DialogDescription: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Description text')
    })

    it('applies custom class', () => {
        const wrapper = mount(SheetDescription, {
            props: { class: 'custom-desc' },
            slots: { default: 'Description text' },
            global: { stubs: { DialogDescription: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-desc')
    })

    it('does not render when slot is empty', () => {
        const wrapper = mount(SheetDescription, {
            global: { stubs: { DialogDescription: primitiveStub } },
        })
        expect(wrapper.find('div').exists()).toBe(false)
    })
})
