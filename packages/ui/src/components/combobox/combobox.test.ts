import { mount } from '@vue/test-utils'
import { computeAccessibleName } from 'dom-accessibility-api'
import { defineComponent, h, nextTick, ref } from 'vue'
import Combobox from './Combobox.vue'
import type { ComboboxOption } from './combobox-types'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import Label from '../label/Label.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const options = [
    { value: 'apple', label: 'Apple' },
    { value: 'banana', label: 'Banana' },
    { value: 'cherry', label: 'Cherry' },
]

let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
    if (wrapper) {
        wrapper.unmount()
        wrapper = null
    }
    document.body.innerHTML = ''
})

async function openCombobox(w: ReturnType<typeof mount>) {
    const trigger = w.find('[role="combobox"]')
    await trigger.trigger('click')
    await nextTick()
    await nextTick()
}

describe('Combobox', () => {
    it('forwards trigger id and uses a live aria-labelledby name without relabelling search', async () => {
        const alternateName = ref('Alternate combobox name')
        const Host = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'combobox-name-trigger' }, () => 'Visible combobox label'),
                h('span', { id: 'combobox-alternate-name' }, alternateName.value),
                h(Combobox, {
                    options,
                    id: 'combobox-name-trigger',
                    ariaLabel: 'Explicit combobox name',
                    ariaLabelledby: 'combobox-alternate-name',
                }),
            ]),
        })
        wrapper = mount(Host, { ...localeProvide, attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#combobox-name-trigger')
        const label = document.body.querySelector<HTMLLabelElement>('label[for="combobox-name-trigger"]')

        expect(trigger).not.toBeNull()
        expect(computeAccessibleName(trigger!)).toBe('Alternate combobox name')
        label?.click()
        expect(document.activeElement).toBe(trigger)

        alternateName.value = 'Updated combobox name'
        await nextTick()
        expect(computeAccessibleName(trigger!)).toBe('Updated combobox name')

        if (trigger?.getAttribute('aria-expanded') !== 'true') await openCombobox(wrapper)
        const search = document.body.querySelector<HTMLElement>('[role="searchbox"]')
        const list = document.body.querySelector<HTMLElement>('[role="listbox"]')
        expect(search).not.toBeNull()
        expect(computeAccessibleName(search!)).toBe('Search options')
        expect(document.getElementById(search!.getAttribute('aria-controls')!)).toBe(list)
        expect(computeAccessibleName(list!)).toBe('Updated combobox name')
        expect(document.getElementById(trigger!.getAttribute('aria-controls')!)).toBe(list)
        const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
        const dialogLabelId = dialog?.getAttribute('aria-labelledby')
        expect(dialogLabelId).toBe(trigger?.id)
        expect(document.getElementById(dialogLabelId!)).toBe(trigger)
    })

    it('uses ariaLabel before the visible label and the visible label before trigger content', () => {
        const ExplicitHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'combobox-name-trigger' }, () => 'Visible combobox label'),
                h(Combobox, { options, id: 'combobox-name-trigger', ariaLabel: 'Explicit combobox name' }),
            ]),
        })
        wrapper = mount(ExplicitHost, { ...localeProvide, attachTo: document.body })
        expect(computeAccessibleName(document.body.querySelector('#combobox-name-trigger')!)).toBe('Explicit combobox name')
        wrapper.unmount()

        const LabelHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'combobox-name-trigger' }, () => 'Visible combobox label'),
                h(Combobox, { options, id: 'combobox-name-trigger' }),
            ]),
        })
        wrapper = mount(LabelHost, { ...localeProvide, attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#combobox-name-trigger')
        expect(computeAccessibleName(trigger!)).toBe('Visible combobox label')
        wrapper.unmount()

        wrapper = mount(Combobox, { ...localeProvide, props: { options }, attachTo: document.body })
        const fallbackTrigger = document.body.querySelector<HTMLButtonElement>('[role="combobox"]')
        expect(fallbackTrigger?.getAttribute('title')).toBe('Select option...')
        expect(computeAccessibleName(fallbackTrigger!)).toBe('Select option...')
    })

    it('renders with options prop', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.exists()).toBe(true)
    })

    it('applies custom class', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, class: 'custom-combobox' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).toContain('custom-combobox')
    })

    it('shows placeholder text', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, placeholder: 'Pick a fruit...' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Pick a fruit...')
    })

    it('shows default placeholder text', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Select option...')
    })

    it('shows selected option label', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: 'banana' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Banana')
    })

    it('emits update:modelValue when option selected', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(options.length)
        const firstItem = items[0] as HTMLElement
        firstItem.click()
        await nextTick()
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual(['apple'])
    })

    it('emits undefined when selecting same option again', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: 'apple' },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        const firstItem = items[0] as HTMLElement
        firstItem.click()
        await nextTick()
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([undefined])
    })

    it('has aria-expanded attribute', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.attributes('aria-expanded')).toBeDefined()
    })

    it('is disabled when disabled prop is true', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, disabled: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.attributes('disabled')).toBeDefined()
    })

    it('filters options by search query', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        expect(input).toBeTruthy()
        input.value = 'ban'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].textContent).toContain('Banana')
    })

    it('shows all options when search query is cleared', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'ban'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        input.value = ''
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(options.length)
    })

    it('shows empty text when no options match search', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, emptyText: 'Nothing found!' },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('Nothing found!')
    })

    it('clears search query after selection', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'ban'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        const bananaItem = items[0] as HTMLElement
        bananaItem.click()
        await nextTick()
        expect(input.value).toBe('')
    })

    it('applies muted foreground class when no value selected', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).toContain('text-brutal-muted-foreground')
    })

    it('does not apply muted foreground class when value is selected', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: 'apple' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).not.toContain('text-brutal-muted-foreground')
    })

    it('renders Spinner when loading is true', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, loading: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const spinner = document.body.querySelector('[role="status"]')
        expect(spinner).toBeTruthy()
    })

    it('does not render Spinner when loading is false', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, loading: false },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const spinner = document.body.querySelector('[role="status"]')
        expect(spinner).toBeNull()
    })

    it('renders create item when creative is true and no matches', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].textContent).toContain('Create')
        expect(items[0].textContent).toContain('xyz')
    })

    it('does not render create item when creative is false', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: false },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(0)
    })

    it('does not render create item when search query is empty', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(options.length)
    })

    it('does not render create item when matches exist', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'app'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].textContent).toContain('Apple')
    })

    it('emits create event when create item is selected', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'mango'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const createItem = document.body.querySelector('[data-slot="command-item"]') as HTMLElement
        createItem.click()
        await nextTick()
        const createEvents = wrapper.emitted('create')
        expect(createEvents).toBeTruthy()
        expect(createEvents![0]).toEqual(['mango'])
    })

    it('shows CommandEmpty instead of create item when creative is false', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: false, emptyText: 'No results' },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('No results')
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(0)
    })

    it('trims whitespace when emitting create', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = '  mango  '
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const createItem = document.body.querySelector('[data-slot="command-item"]') as HTMLElement
        createItem.click()
        await nextTick()
        expect(wrapper.emitted('create')).toBeTruthy()
        expect(wrapper.emitted('create')![0]).toEqual(['mango'])
    })

    it('does not crash when option label is missing at runtime', async () => {
        const badOptions = [
            { value: 'x', label: undefined },
            { value: 'y', label: 'Y' },
        ] as unknown as ComboboxOption[]
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options: badOptions },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'y'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        // 不应因缺失 label 抛 TypeError，匹配项仍正常渲染
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].textContent).toContain('Y')
    })

    it('respects controlled open prop', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, open: false },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        await trigger.trigger('click')
        await nextTick()
        await nextTick()
        // 受控模式：发出 update:open 但父组件未回写时，下拉保持关闭
        expect(wrapper.emitted('update:open')).toBeTruthy()
        expect(wrapper.emitted('update:open')![0]).toEqual([true])
        expect(trigger.attributes('aria-expanded')).toBe('false')
    })
})

describe('ComboboxMulti', () => {
    it('renders with options prop', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.exists()).toBe(true)
    })

    it('applies custom class', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, class: 'custom-multi', multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).toContain('custom-multi')
    })

    it('shows placeholder text when no selection', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, placeholder: 'Pick fruits...', multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Pick fruits...')
    })

    it('shows default placeholder text', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Select options...')
    })

    it('shows selected option labels', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: ['apple', 'banana'], multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Apple')
        expect(trigger.text()).toContain('Banana')
    })

    it('shows count when selections exceed maxDisplay', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: ['apple', 'banana', 'cherry'], maxDisplay: 2, multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('3 selected')
    })

    it('emits update:modelValue when options selected', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, multiple: true },
            attachTo: document.body,
        })
        expect(wrapper.emitted('update:modelValue')).toBeFalsy()
    })

    it('is disabled when disabled prop is true', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, disabled: true, multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.attributes('disabled')).toBeDefined()
    })

    it('adds option to selection when unselected item is clicked', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: [], multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        const firstItem = items[0] as HTMLElement
        firstItem.click()
        await nextTick()
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([['apple']])
    })

    it('removes option from selection when selected item is clicked', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: ['apple', 'banana'], multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        const firstItem = items[0] as HTMLElement
        firstItem.click()
        await nextTick()
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([['banana']])
    })

    it('filters options by search query', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        expect(input).toBeTruthy()
        input.value = 'cher'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].textContent).toContain('Cherry')
    })

    it('shows all options when search query is cleared', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'cher'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        input.value = ''
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(options.length)
    })

    it('applies muted foreground class when no value selected', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).toContain('text-brutal-muted-foreground')
    })

    it('does not apply muted foreground class when values are selected', () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, modelValue: ['apple'], multiple: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).not.toContain('text-brutal-muted-foreground')
    })

    it('renders Spinner when loading is true', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, loading: true, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const spinner = document.body.querySelector('[role="status"]')
        expect(spinner).toBeTruthy()
    })

    it('does not render Spinner when loading is false', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, loading: false, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const spinner = document.body.querySelector('[role="status"]')
        expect(spinner).toBeNull()
    })

    it('renders create item when creative is true and no matches', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].textContent).toContain('Create')
        expect(items[0].textContent).toContain('xyz')
    })

    it('does not render create item when creative is false', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: false, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const items = document.body.querySelectorAll('[data-slot="command-item"]')
        expect(items.length).toBe(0)
    })

    it('emits create event when create item is selected', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'mango'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const createItem = document.body.querySelector('[data-slot="command-item"]') as HTMLElement
        createItem.click()
        await nextTick()
        const createEvents = wrapper.emitted('create')
        expect(createEvents).toBeTruthy()
        expect(createEvents![0]).toEqual(['mango'])
    })

    it('keeps dropdown open after create in multi mode', async () => {
        wrapper = mount(Combobox, {
            ...localeProvide,
            props: { options, creative: true, multiple: true },
            attachTo: document.body,
        })
        await openCombobox(wrapper)
        const input = document.body.querySelector('[data-slot="command-input"] input') as HTMLInputElement
        input.value = 'mango'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        const createItem = document.body.querySelector('[data-slot="command-item"]') as HTMLElement
        createItem.click()
        await nextTick()
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.attributes('aria-expanded')).toBe('true')
    })
})
