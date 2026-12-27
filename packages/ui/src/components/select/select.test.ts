import { vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computeAccessibleName } from 'dom-accessibility-api'
import { defineComponent, h, nextTick, ref } from 'vue'
import Select from './Select.vue'
import type { SelectOption } from './types'
import SelectTrigger from './SelectTrigger.vue'
import SelectContent from './SelectContent.vue'
import SelectItem from './SelectItem.vue'
import SelectLabel from './SelectLabel.vue'
import SelectSeparator from './SelectSeparator.vue'
import SelectScrollUpButton from './SelectScrollUpButton.vue'
import SelectScrollDownButton from './SelectScrollDownButton.vue'
import Label from '../label/Label.vue'

vi.mock('reka-ui', async (importOriginal) => {
    const primitives = await importOriginal<typeof import('reka-ui')>()
    const { ref } = await import('vue')
    return {
        ...primitives,
        injectSelectRootContext: () => ({ open: ref(false), triggerElement: ref<HTMLElement>() }),
    }
})

const primitiveStub = {
    template: '<div><slot /></div>',
}

describe('SelectTrigger', () => {
    it('renders with brutal styling classes', () => {
        const wrapper = mount(SelectTrigger, {
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.find('[role="combobox"], [aria-haspopup="listbox"]')
        expect(trigger.classes()).toContain('border-3')
        expect(trigger.classes()).toContain('border-brutal')
        expect(trigger.classes()).toContain('shadow-brutal')
        expect(trigger.classes()).toContain('bg-brutal-bg')
        expect(trigger.classes()).toContain('text-brutal-fg')
        expect(trigger.classes()).toContain('font-bold')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectTrigger, {
            props: { class: 'custom-trigger' },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.find('[role="combobox"], [aria-haspopup="listbox"]')
        expect(trigger.classes()).toContain('custom-trigger')
    })

    it('applies default icon classes to chevron linked to size prop', () => {
        const wrapper = mount(SelectTrigger, {
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const icon = wrapper.find('svg')
        expect(icon.classes()).toContain('h-4')
        expect(icon.classes()).toContain('w-4')
    })

    it('links chevron icon size to sm trigger size', () => {
        const wrapper = mount(SelectTrigger, {
            props: { size: 'sm' },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const icon = wrapper.find('svg')
        expect(icon.classes()).toContain('h-3')
        expect(icon.classes()).toContain('w-3')
        expect(icon.classes()).not.toContain('h-4')
    })

    it('links chevron icon size to lg trigger size', () => {
        const wrapper = mount(SelectTrigger, {
            props: { size: 'lg' },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const icon = wrapper.find('svg')
        expect(icon.classes()).toContain('h-5')
        expect(icon.classes()).toContain('w-5')
        expect(icon.classes()).not.toContain('h-4')
    })

    it('overrides icon size via iconClass prop', () => {
        const wrapper = mount(SelectTrigger, {
            props: { iconClass: 'h-3 w-3' },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const icon = wrapper.find('svg')
        expect(icon.classes()).toContain('h-3')
        expect(icon.classes()).toContain('w-3')
        expect(icon.classes()).not.toContain('h-5')
    })

    it('applies ARIA invalid and describedby attributes on error with message', () => {
        const wrapper = mount(SelectTrigger, {
            props: {
                id: 'test-select',
                variant: 'error',
                errorMessage: 'This field is required',
            },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.find('[aria-haspopup="listbox"]')
        expect(trigger.attributes('aria-invalid')).toBe('true')
        expect(trigger.attributes('aria-describedby')).toBe('test-select-error')
        const errorP = wrapper.find('p[role="alert"]')
        expect(errorP.attributes('id')).toBe('test-select-error')
        expect(errorP.text()).toBe('This field is required')
    })

    it('自动关联错误和补充说明，并在状态恢复后只保留说明', async () => {
        const wrapper = mount(SelectTrigger, {
            attrs: { 'aria-describedby': 'hint extra' },
            props: { variant: 'error', errorMessage: '请选择部门' },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.get('[aria-haspopup="listbox"]')
        const errorId = wrapper.get('[role="alert"]').attributes('id')
        expect(errorId).toBeTruthy()
        expect(trigger.attributes('aria-describedby')).toBe(`${errorId} hint extra`)
        expect(trigger.attributes('aria-invalid')).toBe('true')

        await wrapper.setProps({ variant: 'default' })
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
        expect(trigger.attributes('aria-invalid')).toBeUndefined()
        expect(trigger.attributes('aria-describedby')).toBe('hint extra')
    })

    it('applies disabled hover suppression classes', () => {
        const wrapper = mount(SelectTrigger, {
            props: { disabled: true },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.find('[aria-haspopup="listbox"]')
        expect(trigger.classes()).toContain('disabled:hover:shadow-none')
        expect(trigger.classes()).toContain('disabled:hover:translate-x-0')
        expect(trigger.classes()).toContain('disabled:hover:translate-y-0')
    })

    it('emits clear on Backspace or Delete keydown when clearable and has value', async () => {
        const wrapper = mount(SelectTrigger, {
            props: {
                clearable: true,
                modelValue: 'apple',
            },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.find('[aria-haspopup="listbox"]')

        await trigger.trigger('keydown', { key: 'Backspace' })
        expect(wrapper.emitted('clear')).toBeTruthy()
        expect(wrapper.emitted('clear')!.length).toBe(1)

        await trigger.trigger('keydown', { key: 'Delete' })
        expect(wrapper.emitted('clear')!.length).toBe(2)
    })

    it('does not emit clear on other keys or when disabled / empty', async () => {
        const wrapper = mount(SelectTrigger, {
            props: {
                clearable: true,
                modelValue: 'apple',
            },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        const trigger = wrapper.find('[aria-haspopup="listbox"]')

        await trigger.trigger('keydown', { key: 'Enter' })
        await trigger.trigger('keydown', { key: 'Space' })
        expect(wrapper.emitted('clear')).toBeFalsy()

        const disabledWrapper = mount(SelectTrigger, {
            props: {
                clearable: true,
                modelValue: 'apple',
                disabled: true,
            },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        await disabledWrapper.find('[aria-haspopup="listbox"]').trigger('keydown', { key: 'Backspace' })
        expect(disabledWrapper.emitted('clear')).toBeFalsy()

        const emptyWrapper = mount(SelectTrigger, {
            props: {
                clearable: true,
                modelValue: '',
            },
            global: { stubs: { SelectTrigger: primitiveStub, SelectIcon: primitiveStub } },
        })
        await emptyWrapper.find('[aria-haspopup="listbox"]').trigger('keydown', { key: 'Backspace' })
        expect(emptyWrapper.emitted('clear')).toBeFalsy()
    })
})

describe('Select accessible name', () => {
    it('uses a live aria-labelledby name before ariaLabel and the associated visible label', async () => {
        const alternateName = ref('Alternate select name')
        const Host = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'select-name-trigger' }, () => 'Visible select label'),
                h('span', { id: 'select-alternate-name' }, alternateName.value),
                h(Select, {
                    id: 'select-name-trigger',
                    options: [{ value: 'a', label: 'Option A' }],
                    ariaLabel: 'Explicit select name',
                    ariaLabelledby: 'select-alternate-name',
                }),
            ]),
        })
        const wrapper = mount(Host, { attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#select-name-trigger')
        const label = document.body.querySelector<HTMLLabelElement>('label[for="select-name-trigger"]')

        expect(trigger).not.toBeNull()
        expect(computeAccessibleName(trigger!)).toBe('Alternate select name')
        label?.click()
        expect(document.activeElement).toBe(trigger)

        alternateName.value = 'Updated select name'
        await nextTick()
        expect(computeAccessibleName(trigger!)).toBe('Updated select name')
        wrapper.unmount()
    })

    it('uses ariaLabel before the visible label and uses the visible label when no explicit name is provided', () => {
        const Host = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'select-name-trigger' }, () => 'Visible select label'),
                h(Select, {
                    id: 'select-name-trigger',
                    options: [{ value: 'a', label: 'Option A' }],
                    ariaLabel: 'Explicit select name',
                }),
            ]),
        })
        const wrapper = mount(Host, { attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#select-name-trigger')

        expect(computeAccessibleName(trigger!)).toBe('Explicit select name')
        wrapper.unmount()

        const LabelOnlyHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'select-name-trigger' }, () => 'Visible select label'),
                h(Select, {
                    id: 'select-name-trigger',
                    options: [{ value: 'a', label: 'Option A' }],
                }),
            ]),
        })
        const labelOnlyWrapper = mount(LabelOnlyHost, { attachTo: document.body })
        const labelOnlyTrigger = document.body.querySelector<HTMLButtonElement>('#select-name-trigger')
        expect(computeAccessibleName(labelOnlyTrigger!)).toBe('Visible select label')
        labelOnlyWrapper.unmount()

        const fallbackWrapper = mount(Select, {
            props: { options: [{ value: 'a', label: 'Option A' }] },
            attachTo: document.body,
        })
        const fallbackTrigger = document.body.querySelector<HTMLButtonElement>('[role="combobox"]')
        expect(fallbackTrigger?.getAttribute('title')).toBe('请选择')
        expect(computeAccessibleName(fallbackTrigger!)).toBe('请选择')
        fallbackWrapper.unmount()
    })
})

describe('SelectContent', () => {
    const contentStubs = {
        SelectPortal: primitiveStub,
        SelectContent: {
            template: '<div data-testid="select-content"><slot /></div>',
        },
        SelectViewport: primitiveStub,
        SelectScrollUpButton: primitiveStub,
        SelectScrollDownButton: primitiveStub,
    }

    it('renders with brutal styling classes', () => {
        const wrapper = mount(SelectContent, {
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="select-content"]')
        expect(content.classes()).toContain('border-3')
        expect(content.classes()).toContain('border-brutal')
        expect(content.classes()).toContain('shadow-brutal')
        expect(content.classes()).toContain('bg-brutal-bg')
        expect(content.classes()).toContain('text-brutal-fg')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectContent, {
            props: { class: 'custom-content' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="select-content"]')
        expect(content.classes()).toContain('custom-content')
    })

    it('applies popper positioning classes', () => {
        const wrapper = mount(SelectContent, {
            props: { position: 'popper' },
            global: { stubs: contentStubs },
        })
        const content = wrapper.find('[data-testid="select-content"]')
        // Popper position adds translate classes for offset
        const classes = content.classes().join(' ')
        expect(classes).toContain('data-[side=bottom]:translate-y-1')
    })
})

describe('SelectItem', () => {
    const itemStubs = {
        SelectItem: primitiveStub,
        SelectItemIndicator: primitiveStub,
        SelectItemText: primitiveStub,
    }

    it('renders slot content', () => {
        const wrapper = mount(SelectItem, {
            props: { value: 'test' },
            slots: { default: 'Item text' },
            global: { stubs: itemStubs },
        })
        expect(wrapper.text()).toBe('Item text')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectItem, {
            props: { value: 'test', class: 'custom-item' },
            global: { stubs: itemStubs },
        })
        expect(wrapper.classes()).toContain('custom-item')
    })

    it('applies default indicator classes', () => {
        const wrapper = mount(SelectItem, {
            props: { value: 'test' },
            global: { stubs: itemStubs },
        })
        const indicator = wrapper.find('span.absolute')
        expect(indicator.classes()).toContain('left-2')
        expect(indicator.classes()).toContain('h-4')
        expect(indicator.classes()).toContain('w-4')
    })

    it('overrides indicator layout via indicatorClass prop', () => {
        const wrapper = mount(SelectItem, {
            props: { value: 'test', indicatorClass: 'left-1 h-3 w-3' },
            global: { stubs: itemStubs },
        })
        const indicator = wrapper.find('span.absolute')
        expect(indicator.classes()).toContain('left-1')
        expect(indicator.classes()).toContain('h-3')
        expect(indicator.classes()).toContain('w-3')
        expect(indicator.classes()).not.toContain('left-2')
    })

    it('overrides check icon size via iconClass prop', () => {
        const wrapper = mount(SelectItem, {
            props: { value: 'test', iconClass: 'h-3 w-3' },
            global: { stubs: itemStubs },
        })
        const icon = wrapper.find('span.absolute svg')
        expect(icon.classes()).toContain('h-3')
        expect(icon.classes()).toContain('w-3')
        expect(icon.classes()).not.toContain('h-4')
    })
})

describe('SelectLabel', () => {
    it('renders slot content', () => {
        const wrapper = mount(SelectLabel, {
            slots: { default: 'Label text' },
            global: { stubs: { SelectLabel: primitiveStub } },
        })
        expect(wrapper.text()).toBe('Label text')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectLabel, {
            props: { class: 'custom-label' },
            global: { stubs: { SelectLabel: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-label')
    })
})

describe('SelectSeparator', () => {
    it('将视觉分隔线从选项语义中隐藏', () => {
        const wrapper = mount(SelectSeparator)
        expect(wrapper.attributes('aria-hidden')).toBe('true')
        expect(wrapper.attributes('decorative')).toBeUndefined()
        expect(wrapper.attributes('role')).toBeUndefined()
    })

    it('renders with separator styling', () => {
        const wrapper = mount(SelectSeparator, {
            global: { stubs: { SelectSeparator: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('h-[var(--sep-thickness,var(--brutal-border-width,3px))]')
        expect(wrapper.classes()).toContain('bg-brutal-fg')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectSeparator, {
            props: { class: 'custom-sep' },
            global: { stubs: { SelectSeparator: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-sep')
    })
})

describe('SelectScrollUpButton', () => {
    it('renders with default classes', () => {
        const wrapper = mount(SelectScrollUpButton, {
            global: { stubs: { SelectScrollUpButton: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('flex')
        expect(wrapper.classes()).toContain('items-center')
        expect(wrapper.classes()).toContain('justify-center')
        expect(wrapper.classes()).toContain('bg-brutal-bg')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectScrollUpButton, {
            props: { class: 'custom-scroll-up' },
            global: { stubs: { SelectScrollUpButton: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-scroll-up')
    })
})

describe('SelectScrollDownButton', () => {
    it('renders with default classes', () => {
        const wrapper = mount(SelectScrollDownButton, {
            global: { stubs: { SelectScrollDownButton: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('flex')
        expect(wrapper.classes()).toContain('items-center')
        expect(wrapper.classes()).toContain('justify-center')
        expect(wrapper.classes()).toContain('bg-brutal-bg')
    })

    it('applies custom class', () => {
        const wrapper = mount(SelectScrollDownButton, {
            props: { class: 'custom-scroll-down' },
            global: { stubs: { SelectScrollDownButton: primitiveStub } },
        })
        expect(wrapper.classes()).toContain('custom-scroll-down')
    })
})

describe('Select.vue', () => {
    const defaultOptions = [
        { label: 'Option 1', value: 'opt1' },
        { label: 'Option 2', value: 'opt2', disabled: true },
        { label: 'Option 3', value: 'opt3' },
    ]

    const groupOptions = [
        { label: 'Apple', value: 'apple', category: 'fruits', categoryName: 'Fresh Fruits' },
        { label: 'Banana', value: 'banana', category: 'fruits', categoryName: 'Fresh Fruits' },
        { label: 'Carrot', value: 'carrot', category: 'vegetables', categoryName: 'Organic Veggies' },
        { label: 'Potato', value: 'potato', category: 'vegetables', categoryName: 'Organic Veggies' },
        { label: 'Milk', value: 'milk' },
    ]

    const selectStubs = {
        SelectRoot: {
            template: '<div data-testid="select-root"><slot /></div>',
        },
        SelectTrigger: {
            props: ['id', 'disabled', 'clearable'],
            template: '<button data-testid="select-trigger" :id="id" :disabled="disabled" :data-clearable="clearable"><slot /></button>',
        },
        SelectValue: {
            props: ['placeholder'],
            template: '<span data-testid="select-value">{{ placeholder }}</span>',
        },
        SelectContent: {
            template: '<div data-testid="select-content"><slot /></div>',
        },
        SelectGroup: {
            template: '<div data-testid="select-group"><slot /></div>',
        },
        SelectLabel: {
            template: '<span data-testid="select-label"><slot /></span>',
        },
        SelectItem: {
            props: ['value', 'disabled'],
            template: '<div data-testid="select-item" :data-value="value" :data-disabled="disabled"><slot /></div>',
        },
    }

    it('renders with placeholder and options', () => {
        const wrapper = mount(Select, {
            props: {
                options: defaultOptions,
                placeholder: 'Select food',
            },
            global: { stubs: selectStubs },
        })

        expect(wrapper.find('[data-testid="select-value"]').text()).toBe('Select food')
        
        const items = wrapper.findAll('[data-testid="select-item"]')
        expect(items.length).toBe(3)
        expect(items[0].text()).toBe('Option 1')
        expect(items[0].attributes('data-value')).toBe('opt1')
        expect(items[1].attributes('data-disabled')).toBe('true')
    })

    it('forwards id, name, required, disabled to SelectRoot and trigger in integrated mode', () => {
        const wrapper = mount(Select, {
            props: {
                options: defaultOptions,
                id: 'my-select-id',
                name: 'my-select-name',
                required: true,
                disabled: true,
            },
            global: {
                stubs: {
                    ...selectStubs,
                    SelectTrigger: {
                        props: ['id', 'disabled'],
                        template: '<button data-testid="select-trigger" :id="id" :disabled="disabled"><slot /></button>',
                    }
                }
            },
        })

        const selectRoot = wrapper.find('[data-testid="select-root"]')
        expect(selectRoot.attributes('id')).toBeUndefined()
        expect(selectRoot.attributes('name')).toBe('my-select-name')
        expect(selectRoot.attributes('required')).toBe('true')
        expect(selectRoot.attributes('disabled')).toBe('true')

        const trigger = wrapper.find('[data-testid="select-trigger"]')
        expect(trigger.attributes('id')).toBe('my-select-id')
        expect(trigger.attributes()).toHaveProperty('disabled')
    })

    it('handles grouping with groupField', () => {
        const wrapper = mount(Select, {
            props: {
                options: groupOptions,
                groupField: 'category',
            },
            global: { stubs: selectStubs },
        })

        const groups = wrapper.findAll('[data-testid="select-group"]')
        expect(groups.length).toBe(2)

        const labels = wrapper.findAll('[data-testid="select-label"]')
        expect(labels.length).toBe(2)
        expect(labels[0].text()).toBe('fruits')
        expect(labels[1].text()).toBe('vegetables')

        const fruitsItems = groups[0].findAll('[data-testid="select-item"]')
        expect(fruitsItems.length).toBe(2)
        expect(fruitsItems[0].text()).toBe('Apple')
        expect(fruitsItems[1].text()).toBe('Banana')

        const ungroupedItems = wrapper.findAll('[data-testid="select-content"] > [data-testid="select-item"]')
        expect(ungroupedItems.length).toBe(1)
        expect(ungroupedItems[0].text()).toBe('Milk')
    })

    it('按分组首次出现的顺序显示，保留有效的零值标题和组内顺序', () => {
        const options = [
            { label: '蓝色', value: 'blue', id: 10, title: null },
            { label: '黑色', value: 'black' },
            { label: '黄色', value: 'yellow', id: 2, title: ' ' },
            { label: '青色', value: 'cyan', id: 10, title: '青色组' },
            { label: '红色', value: 'red', id: 3, title: 0 },
            { label: '白色', value: 'white', id: ' ' },
        ]
        const wrapper = mount(Select, {
            props: { options, groupField: 'id', groupLabel: 'title' },
            global: { stubs: selectStubs },
        })
        const labels = wrapper.findAll('[data-testid="select-label"]').map(node => node.text())
        const rows = wrapper.findAll('[data-testid="select-item"]').map(node => node.text())
        expect(labels).toEqual(['10', '2', '0'])
        expect(rows).toEqual(['蓝色', '青色', '黄色', '红色', '黑色', '白色'])
    })

    it('uses groupLabel for group header when provided', () => {
        const wrapper = mount(Select, {
            props: {
                options: groupOptions,
                groupField: 'category',
                groupLabel: 'categoryName',
            },
            global: { stubs: selectStubs },
        })

        const labels = wrapper.findAll('[data-testid="select-label"]')
        expect(labels.length).toBe(2)
        expect(labels[0].text()).toBe('Fresh Fruits')
        expect(labels[1].text()).toBe('Organic Veggies')
    })

    it('binds and updates v-model correctly', async () => {
        const wrapper = mount(Select, {
            props: {
                options: defaultOptions,
                modelValue: 'opt1',
                'onUpdate:modelValue': (e: any) => wrapper.setProps({ modelValue: e }),
            },
            global: { stubs: selectStubs },
        })

        expect(wrapper.vm.modelValue).toBe('opt1')
    })

    it('renders without error when options is null (non-grouped)', () => {
        const wrapper = mount(Select, {
            props: {
                options: null as unknown as SelectOption[],
            },
            global: { stubs: selectStubs },
        })

        expect(wrapper.find('[data-testid="select-content"]').exists()).toBe(true)
        expect(wrapper.findAll('[data-testid="select-item"]').length).toBe(0)
    })

    it('renders without error when options is null (grouped)', () => {
        const wrapper = mount(Select, {
            props: {
                options: null as unknown as SelectOption[],
                groupField: 'category',
            },
            global: { stubs: selectStubs },
        })

        expect(wrapper.find('[data-testid="select-content"]').exists()).toBe(true)
        expect(wrapper.findAll('[data-testid="select-group"]').length).toBe(0)
        expect(wrapper.findAll('[data-testid="select-item"]').length).toBe(0)
    })

    describe('atomic slot mode', () => {
        it('renders user-supplied slot content when default slot is provided', () => {
            const wrapper = mount(Select, {
                slots: {
                    default: `
                        <div data-testid="user-trigger">user trigger</div>
                        <div data-testid="user-content">
                            <div data-testid="user-item" data-value="apple">苹果</div>
                            <div data-testid="user-item" data-value="banana">香蕉</div>
                        </div>
                    `,
                },
                global: { stubs: selectStubs },
            })

            expect(wrapper.find('[data-testid="user-trigger"]').exists()).toBe(true)
            expect(wrapper.find('[data-testid="user-trigger"]').text()).toBe('user trigger')
            const userItems = wrapper.findAll('[data-testid="user-item"]')
            expect(userItems.length).toBe(2)
            expect(userItems[0].text()).toBe('苹果')
            expect(userItems[0].attributes('data-value')).toBe('apple')
            expect(userItems[1].text()).toBe('香蕉')
        })

        it('does not render integrated trigger/content/items when slot is provided', () => {
            const wrapper = mount(Select, {
                props: { options: defaultOptions },
                slots: {
                    default: '<div data-testid="user-slot"></div>',
                },
                global: { stubs: selectStubs },
            })

            expect(wrapper.find('[data-testid="select-trigger"]').exists()).toBe(false)
            expect(wrapper.find('[data-testid="select-content"]').exists()).toBe(false)
            expect(wrapper.find('[data-testid="select-item"]').exists()).toBe(false)
            expect(wrapper.find('[data-testid="select-value"]').exists()).toBe(false)
        })

        it('binds v-model through SelectRoot in slot mode', async () => {
            const wrapper = mount(Select, {
                props: { modelValue: 'opt1' },
                slots: { default: '<div data-testid="user-slot"></div>' },
                global: { stubs: selectStubs },
            })

            expect(wrapper.vm.modelValue).toBe('opt1')
        })

        it('falls back to integrated mode when no slot is provided', () => {
            const wrapper = mount(Select, {
                props: { options: defaultOptions, placeholder: 'Pick one' },
                global: { stubs: selectStubs },
            })

            expect(wrapper.find('[data-testid="select-trigger"]').exists()).toBe(true)
            expect(wrapper.find('[data-testid="select-content"]').exists()).toBe(true)
            expect(wrapper.find('[data-testid="select-value"]').text()).toBe('Pick one')
            expect(wrapper.findAll('[data-testid="select-item"]').length).toBe(3)
        })
    })

    it('响应自定义触发器与整组内容的动态切换', async () => {
        const mode = ref('integrated')
        const wrapper = mount(defineComponent(() => () => h(Select, { options: defaultOptions }, {
            ...mode.value === 'trigger' && { trigger: () => h('span', '选择部门') },
            ...mode.value === 'custom' && { default: () => h('span', '管理部门') },
        })), { global: { stubs: selectStubs } })
        const trigger = () => wrapper.find('[data-testid="select-trigger"]')
        const items = () => wrapper.findAll('[data-testid="select-item"]')
        expect(trigger().exists()).toBe(true)

        mode.value = 'trigger'
        await nextTick()
        expect(trigger().exists()).toBe(false)
        expect(wrapper.text()).toContain('选择部门')
        expect(items()).toHaveLength(defaultOptions.length)

        mode.value = 'custom'
        await nextTick()
        expect(wrapper.text()).toBe('管理部门')
        expect(items()).toHaveLength(0)

        mode.value = 'integrated'
        await nextTick()
        expect(trigger().exists()).toBe(true)
        expect(items()).toHaveLength(defaultOptions.length)
    })

    describe('trigger slot mode', () => {
        it('renders named trigger slot content when trigger slot is provided', () => {
            const wrapper = mount(Select, {
                props: { options: defaultOptions },
                slots: {
                    trigger: '<button data-testid="custom-trigger">Custom Trigger</button>',
                },
                global: { stubs: selectStubs },
            })

            expect(wrapper.find('[data-testid="custom-trigger"]').exists()).toBe(true)
            expect(wrapper.find('[data-testid="custom-trigger"]').text()).toBe('Custom Trigger')
        })

        it('still renders integrated SelectContent when trigger slot is used', () => {
            const wrapper = mount(Select, {
                props: { options: defaultOptions },
                slots: {
                    trigger: '<button data-testid="custom-trigger">Custom Trigger</button>',
                },
                global: { stubs: selectStubs },
            })

            expect(wrapper.find('[data-testid="select-content"]').exists()).toBe(true)
            expect(wrapper.findAll('[data-testid="select-item"]').length).toBe(3)
        })

        it('does not render built-in SelectTrigger when trigger slot is provided', () => {
            const wrapper = mount(Select, {
                props: { options: defaultOptions },
                slots: {
                    trigger: '<button data-testid="custom-trigger">Custom Trigger</button>',
                },
                global: { stubs: selectStubs },
            })

            expect(wrapper.find('[data-testid="select-trigger"]').exists()).toBe(false)
        })

        it('disables clearable when required is true', () => {
            const wrapper = mount(Select, {
                props: {
                    options: defaultOptions,
                    required: true,
                    clearable: true,
                },
                global: { stubs: selectStubs },
            })
            const trigger = wrapper.findComponent(SelectTrigger)
            expect(trigger.props('clearable')).toBe(false)
        })

        it('falls back to locale placeholder when placeholder is not provided', () => {
            const wrapper = mount(Select, {
                props: {
                    options: defaultOptions,
                },
                global: { stubs: selectStubs },
            })
            expect(wrapper.find('[data-testid="select-value"]').text()).toBe('请选择')
        })
    })
})
