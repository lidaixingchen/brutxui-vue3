import { Comment, Fragment, h, nextTick, ref } from 'vue'
import { AlertDialogRoot, AlertDialogContent as RekaAlertDialogContent } from 'reka-ui'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { mount } from '@vue/test-utils'
import AlertDialogContent from './AlertDialogContent.vue'
import AlertDialogHeader from './AlertDialogHeader.vue'
import AlertDialogFooter from './AlertDialogFooter.vue'
import AlertDialogTitle from './AlertDialogTitle.vue'
import AlertDialogDescription from './AlertDialogDescription.vue'
import AlertDialogAction from './AlertDialogAction.vue'
import AlertDialogCancel from './AlertDialogCancel.vue'

const primitiveStub = {
    template: '<div><slot /></div>',
}

describe('AlertDialogContent', () => {
    const contentStubs = {
        AlertDialogPortal: primitiveStub,
        AlertDialogOverlay: {
            template: '<div data-testid="alert-dialog-overlay"><slot /></div>',
        },
        AlertDialogContent: {
            template: '<div data-testid="alert-dialog-content"><slot /></div>',
        },
    }

    it('renders with brutal styling classes', () => {
        const wrapper = mount(AlertDialogContent, {
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="alert-dialog-content"]')
        expect(content.classes()).toContain('border-3')
        expect(content.classes()).toContain('border-brutal')
        expect(content.classes()).toContain('shadow-brutal-xl')
        expect(content.classes()).toContain('bg-brutal-bg')
        expect(content.classes()).toContain('text-brutal-fg')
        expect(content.classes()).toContain('rounded-brutal')
    })

    it('applies custom class', () => {
        const wrapper = mount(AlertDialogContent, {
            props: { class: 'custom-content' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="alert-dialog-content"]')
        expect(content.classes()).toContain('custom-content')
    })

    it('forwards attrs to content primitive (Teleport 根节点下 aria-*/data-* 不丢失)', () => {
        const wrapper = mount(AlertDialogContent, {
            attrs: { 'data-custom': 'foo', 'aria-label': 'Custom dialog' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="alert-dialog-content"]')
        expect(content.attributes('data-custom')).toBe('foo')
        expect(content.attributes('aria-label')).toBe('Custom dialog')
    })

    it('merges overlayClass into overlay', () => {
        const wrapper = mount(AlertDialogContent, {
            props: { overlayClass: 'custom-overlay' },
            global: { stubs: contentStubs },
        })
        const overlay = wrapper.find('[data-testid="alert-dialog-overlay"]')
        expect(overlay.classes()).toContain('custom-overlay')
    })

    it('preserves consumer layer tokens in content styles', () => {
        const customLayer = '3333'
        const wrapper = mount(AlertDialogContent, {
            attrs: { style: { '--z-index-dialog': customLayer } },
            global: { stubs: contentStubs },
        })

        expect(wrapper.find('[data-testid="alert-dialog-content"]').attributes('style'))
            .toContain(`--z-index-dialog: ${customLayer}`)
    })
})

describe('AlertDialogHeader', () => {
    it('renders slot content', () => {
        const wrapper = mount(AlertDialogHeader, {
            slots: { default: 'Header text' },
        })
        expect(wrapper.text()).toBe('Header text')
    })

    it('applies custom class', () => {
        const wrapper = mount(AlertDialogHeader, {
            props: { class: 'custom-header' },
        })
        expect(wrapper.classes()).toContain('custom-header')
    })

    it('accepts array/object class forms', () => {
        const wrapper = mount(AlertDialogHeader, {
            props: { class: ['custom-header', { 'foo': true, 'bar': false }] },
            slots: { default: 'Header text' },
        })
        expect(wrapper.classes()).toContain('custom-header')
        expect(wrapper.classes()).toContain('foo')
        expect(wrapper.classes()).not.toContain('bar')
    })

    it('forwards attrs to root element', () => {
        const wrapper = mount(AlertDialogHeader, {
            attrs: { 'data-testid': 'header-root', 'aria-label': 'header' },
            slots: { default: 'Header text' },
        })
        expect(wrapper.attributes('data-testid')).toBe('header-root')
        expect(wrapper.attributes('aria-label')).toBe('header')
    })
})

describe('AlertDialogFooter', () => {
    it('renders slot content', () => {
        const wrapper = mount(AlertDialogFooter, {
            slots: { default: 'Footer text' },
        })
        expect(wrapper.text()).toBe('Footer text')
    })

    it('applies custom class', () => {
        const wrapper = mount(AlertDialogFooter, {
            props: { class: 'custom-footer' },
            slots: { default: 'Footer text' },
        })
        expect(wrapper.classes()).toContain('custom-footer')
    })

    it('renders nothing when default slot is empty', () => {
        const wrapper = mount(AlertDialogFooter)
        expect(wrapper.find('div').exists()).toBe(false)
    })

    it('accepts array/object class forms', () => {
        const wrapper = mount(AlertDialogFooter, {
            props: { class: ['custom-footer', { 'baz': true }] },
            slots: { default: 'Footer text' },
        })
        expect(wrapper.classes()).toContain('custom-footer')
        expect(wrapper.classes()).toContain('baz')
    })
})

describe('AlertDialogTitle', () => {
    it('renders slot content', () => {
        const wrapper = mount(AlertDialogTitle, {
            slots: { default: 'Title text' },
            global: { stubs: { AlertDialogTitle: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Title text')
    })

    it('applies custom class', () => {
        const wrapper = mount(AlertDialogTitle, {
            props: { class: 'custom-title' },
            global: { stubs: { AlertDialogTitle: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-title')
    })

    it('renders default fallback when slot is empty', () => {
        const wrapper = mount(AlertDialogTitle, {
            global: { stubs: { AlertDialogTitle: primitiveStub } },
        })
        expect(wrapper.text()).toBe('操作确认')
    })

    it('空标题跟随语言包切换，缺少标题文案时使用默认语言', async () => {
        const locale = ref(en)
        const wrapper = mount(AlertDialogTitle, {
            global: { stubs: { AlertDialogTitle: primitiveStub }, provide: { [LOCALE_INJECTION_KEY]: locale } },
            slots: { default: () => h(Fragment, [h(Comment), '   ']) },
        })
        expect(wrapper.text()).toBe('Alert')
        locale.value = { ...en, dialog: { ...en.dialog, alertTitle: '确认清理' } }
        await nextTick()
        expect(wrapper.text()).toBe('确认清理')
        locale.value = { ...en, dialog: { ...en.dialog, alertTitle: undefined } }
        await nextTick()
        expect(wrapper.text()).toBe('操作确认')
    })

    it('动态标题填入、清空时仅渲染一次插槽', async () => {
        const label = ref(' ')
        const title = vi.fn(() => h('strong', label.value))
        const wrapper = mount(AlertDialogTitle, {
            global: { stubs: { AlertDialogTitle: primitiveStub } },
            slots: { default: title },
        })
        expect(wrapper.text()).toBe('操作确认')
        expect(title).toHaveBeenCalledTimes(1)
        label.value = '删除草稿？'
        await nextTick()
        expect(wrapper.get('strong').text()).toBe(label.value)
        expect(title).toHaveBeenCalledTimes(2)
        label.value = ''
        await nextTick()
        expect(wrapper.text()).toBe('操作确认')
        expect(title).toHaveBeenCalledTimes(3)
    })
})

describe('AlertDialogDescription', () => {
    it('renders slot content', () => {
        const wrapper = mount(AlertDialogDescription, {
            slots: { default: 'Description text' },
            global: { stubs: { AlertDialogDescription: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Description text')
    })

    it('applies custom class', () => {
        const wrapper = mount(AlertDialogDescription, {
            props: { class: 'custom-desc' },
            global: { stubs: { AlertDialogDescription: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-desc')
    })
})

describe('AlertDialogAction', () => {
    it('renders slot content', () => {
        const wrapper = mount(AlertDialogAction, {
            slots: { default: 'Confirm' },
            global: { stubs: { AlertDialogAction: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Confirm')
    })

    it('applies custom class', () => {
        const wrapper = mount(AlertDialogAction, {
            props: { class: 'custom-action' },
            global: { stubs: { AlertDialogAction: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-action')
    })

    it('renders with default variant by default', () => {
        const wrapper = mount(AlertDialogAction, {
            global: { stubs: { AlertDialogAction: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('bg-brutal-bg')
    })

    it.each([
        ['primary', 'bg-brutal-primary'],
        ['danger', 'bg-brutal-destructive'],
    ] as const)('applies the %s variant and forwards native button attributes', (variant, backgroundClass) => {
        const wrapper = mount(AlertDialogAction, {
            props: { variant, class: ['custom-action', { 'confirm-action': true }] },
            attrs: { type: 'submit', disabled: true, name: 'decision', form: 'confirmation', 'aria-label': 'Confirm' },
            global: { stubs: { AlertDialogAction: { template: '<button><slot /></button>' } } },
        })
        const button = wrapper.get('button')

        expect(button.classes()).toEqual(expect.arrayContaining([backgroundClass, 'custom-action', 'confirm-action']))
        expect(button.attributes()).toMatchObject({
            type: 'submit',
            disabled: '',
            name: 'decision',
            form: 'confirmation',
            'aria-label': 'Confirm',
        })
        expect(button.attributes('variant')).toBeUndefined()
    })
})

describe('AlertDialogCancel', () => {
    it('在 Reka 面板中保留取消按钮的样式、插槽和原生属性', () => {
        const wrapper = mount(AlertDialogRoot, {
            attachTo: document.body,
            props: { defaultOpen: true },
            slots: { default: () => h(RekaAlertDialogContent, null, () => [
                h(AlertDialogTitle, null, () => '清理草稿？'),
                h(AlertDialogDescription, null, () => '请确认是否继续。'),
                h(AlertDialogCancel, { class: 'custom-cancel', name: 'cancel' }, () => '保留草稿'),
            ]) },
        })
        try {
            const panel = wrapper.get('[role="alertdialog"]')
            const title = panel.get('h2').element
            const description = panel.get('p').element
            expect(panel.attributes()).toMatchObject({ 'aria-labelledby': title.id, 'aria-describedby': description.id })
            expect(document.getElementById(title.id)).toBe(title)
            expect(document.getElementById(description.id)).toBe(description)
            const cancel = panel.get('button')
            expect(cancel.text()).toBe('保留草稿')
            expect(cancel.classes()).toEqual(expect.arrayContaining(['custom-cancel', 'bg-transparent']))
            expect(cancel.attributes()).toMatchObject({ type: 'button', name: 'cancel' })
        } finally {
            wrapper.unmount()
        }
    })
})
