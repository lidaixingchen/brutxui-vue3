import { mount } from '@vue/test-utils'
import { computeAccessibleName } from 'dom-accessibility-api'
import { defineComponent, h, nextTick, ref } from 'vue'
import Cascader from './Cascader.vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import type { CascaderOption } from './cascader-types'
import Label from '../label/Label.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const options: CascaderOption[] = [
    {
        value: 'zh',
        label: 'China',
        children: [
            {
                value: 'bj',
                label: 'Beijing',
                children: [
                    { value: 'hd', label: 'Haidian' },
                    { value: 'cy', label: 'Chaoyang' },
                ]
            },
            {
                value: 'sh',
                label: 'Shanghai',
            }
        ]
    },
    {
        value: 'us',
        label: 'USA',
        children: [
            { value: 'ny', label: 'New York' },
            { value: 'ca', label: 'California' },
        ]
    }
]

let wrapper: ReturnType<typeof mount> | null = null

function findOption(label: string) {
    return Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
        .find(row => row.querySelector('[data-slot="cascader-option-label"]')?.textContent === label)
}

afterEach(() => {
    if (wrapper) {
        wrapper.unmount()
        wrapper = null
    }
    document.body.textContent = ''
})

describe('Cascader', () => {
    it('associates a visible label with the trigger and prioritizes a live aria-labelledby name', async () => {
        const alternateName = ref('Alternate cascader name')
        const Host = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'cascader-name-trigger' }, () => 'Visible cascader label'),
                h('span', { id: 'cascader-alternate-name' }, alternateName.value),
                h(Cascader, {
                    options,
                    id: 'cascader-name-trigger',
                    ariaLabel: 'Explicit cascader name',
                    ariaLabelledby: 'cascader-alternate-name',
                }),
            ]),
        })
        wrapper = mount(Host, { ...localeProvide, attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#cascader-name-trigger')
        const label = document.body.querySelector<HTMLLabelElement>('label[for="cascader-name-trigger"]')

        expect(trigger).not.toBeNull()
        expect(computeAccessibleName(trigger!)).toBe('Alternate cascader name')
        label?.click()
        expect(document.activeElement).toBe(trigger)

        alternateName.value = 'Updated cascader name'
        await nextTick()
        expect(computeAccessibleName(trigger!)).toBe('Updated cascader name')

        if (trigger?.getAttribute('aria-expanded') !== 'true') {
            trigger?.click()
            await nextTick()
            await nextTick()
        }
        const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
        const dialogLabelId = dialog?.getAttribute('aria-labelledby')
        expect(dialogLabelId).toBe(trigger?.id)
        expect(document.getElementById(dialogLabelId!)).toBe(trigger)
        const rootList = document.body.querySelector<HTMLElement>('[role="listbox"]')
        expect(computeAccessibleName(rootList!)).toBe('Updated cascader name')
    })

    it('uses ariaLabel before the visible label and the visible label before trigger content', () => {
        const ExplicitHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'cascader-name-trigger' }, () => 'Visible cascader label'),
                h(Cascader, { options, id: 'cascader-name-trigger', ariaLabel: 'Explicit cascader name' }),
            ]),
        })
        wrapper = mount(ExplicitHost, { ...localeProvide, attachTo: document.body })
        expect(computeAccessibleName(document.body.querySelector('#cascader-name-trigger')!)).toBe('Explicit cascader name')
        wrapper.unmount()

        const LabelHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'cascader-name-trigger' }, () => 'Visible cascader label'),
                h(Cascader, { options, id: 'cascader-name-trigger' }),
            ]),
        })
        wrapper = mount(LabelHost, { ...localeProvide, attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#cascader-name-trigger')
        expect(computeAccessibleName(trigger!)).toBe('Visible cascader label')
        wrapper.unmount()

        wrapper = mount(Cascader, { ...localeProvide, props: { options }, attachTo: document.body })
        const fallbackTrigger = document.body.querySelector<HTMLButtonElement>('[role="combobox"]')
        expect(fallbackTrigger?.getAttribute('title')).toBe('Select path...')
        expect(computeAccessibleName(fallbackTrigger!)).toBe('Select path...')
    })

    it('renders with options prop', () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.exists()).toBe(true)
    })

    it('shows placeholder text', () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options, placeholder: 'Pick a path...' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Pick a path...')
    })

    it('does not open when disabled', async () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options, disabled: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')

        await trigger.trigger('click')
        await nextTick()

        expect(trigger.attributes('aria-expanded')).toBe('false')
        expect(wrapper.emitted('update:open')).toBeFalsy()
    })

    it('shows selected path labels in single mode', () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options, modelValue: ['zh', 'bj', 'hd'] },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('China / Beijing / Haidian')
    })

    it('supports clearable in single mode', async () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options, modelValue: ['zh', 'bj', 'hd'], clearable: true },
            attachTo: document.body,
        })
        expect(wrapper.find('button[aria-label="Clear"]').exists()).toBe(false)

        await wrapper.get('.relative.w-full').trigger('mouseenter')
        await nextTick()

        const clearButton = wrapper.find('button[aria-label="Clear"]')
        expect(clearButton.exists()).toBe(true)
        await clearButton.trigger('click')
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([])
    })

    it('supports keyboard navigation - Escape to close', async () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options },
            attachTo: document.body,
        })
        ;(wrapper.vm as any).open = true
        await nextTick()
        expect((wrapper.vm as any).open).toBe(true)

        const trigger = wrapper.find('[role="combobox"]')
        await trigger.trigger('keydown', { key: 'Escape' })
        await nextTick()
        expect((wrapper.vm as any).open).toBe(false)
    })

    it('supports multiple mode checkbox selection and toggleCheckbox', async () => {
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options, multiple: true, modelValue: [] },
            attachTo: document.body,
        })

        const vm = wrapper.vm as any
        const optionZh = options[0]
        const optionBj = optionZh.children![0]

        // 1. Select option using toggleCheckbox with checked=true (with activePath populated as in real interactions)
        vm.activePath = ['zh', 'bj']
        vm.toggleCheckbox(optionBj, 1, true)
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([['zh', 'bj', 'hd'], ['zh', 'bj', 'cy']])

        // 2. Deselect option using toggleCheckbox with checked=false
        wrapper.setProps({ modelValue: [['zh', 'bj', 'hd'], ['zh', 'bj', 'cy']] })
        await nextTick()
        vm.activePath = ['zh', 'bj']
        vm.toggleCheckbox(optionBj, 1, false)
        expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toEqual([])
    })

    it('invalidates leaf cache when options mutate in place', async () => {
        // 父组件原地变更（不改 options 引用）时，deep watch 应清空叶子缓存，
        // 否则新加入的叶子不会计入勾选统计
        const optsRef = ref<CascaderOption[]>([
            { value: 'p', label: 'P', children: [{ value: 'a', label: 'A' }] },
        ])
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options: optsRef.value, multiple: true, modelValue: [] },
            attachTo: document.body,
        })
        const vm = wrapper.vm as any
        vm.activePath = ['p']

        // 首次计算并缓存 'p' 的叶子集合（此时只有 'a'）
        expect(vm.getOptionCheckState(optsRef.value[0], 0)).toBe('unchecked')

        // 原地 push 新叶子（引用不变），deep watch 应在 nextTick 后清空缓存
        optsRef.value[0].children!.push({ value: 'b', label: 'B' })
        await nextTick()

        vm.toggleCheckbox(optsRef.value[0], 0, true)
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([['p', 'a'], ['p', 'b']])
    })

    it('computes correct leaf paths when an option subtree is shared across parents', async () => {
        // 同一 option 对象引用挂在两个父节点下：缓存若含父路径会串数据，
        // 应按当前父路径拼接出各自的完整叶子路径
        const sharedSubtree: CascaderOption[] = [
            { value: 'mid', label: 'Mid', children: [{ value: 'leaf', label: 'Leaf' }] },
        ]
        const opts: CascaderOption[] = [
            { value: 'p1', label: 'P1', children: sharedSubtree },
            { value: 'p2', label: 'P2', children: sharedSubtree },
        ]
        wrapper = mount(Cascader, {
            ...localeProvide,
            props: { options: opts, multiple: true, modelValue: [] },
            attachTo: document.body,
        })
        const vm = wrapper.vm as any

        vm.activePath = ['p1', 'mid']
        vm.toggleCheckbox(opts[0]!.children![0], 1, true)
        expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([['p1', 'mid', 'leaf']])

        vm.activePath = ['p2', 'mid']
        vm.toggleCheckbox(opts[1]!.children![0], 1, true)
        expect(wrapper.emitted('update:modelValue')?.[1]?.[0]).toEqual([['p2', 'mid', 'leaf']])
    })

    describe('trail highlighting', () => {
        it('applies trail style to parent nodes of selected path in single mode', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, modelValue: ['zh', 'bj', 'hd'], open: true },
                attachTo: document.body,
            })
            await nextTick()

            const findRow = (label: string) => Array.from(document.querySelectorAll('[role="option"]'))
                .find(row => row.querySelector('[data-slot="cascader-option-label"]')?.textContent === label)

            const china = findRow('China')!
            expect(china.hasAttribute('data-selected-trail')).toBe(true)
            expect(findRow('USA')?.hasAttribute('data-selected-trail')).toBe(false)

            china.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
            await nextTick()
            expect(findRow('Haidian')?.getAttribute('aria-selected')).toBe('true')
            const beijing = findRow('Beijing')!
            expect(beijing.hasAttribute('data-selected-trail')).toBe(true)

            beijing.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
            await nextTick()
            expect(findRow('Haidian')?.hasAttribute('data-selected-trail')).toBe(false)
        })

        it('does not apply trail when no value is selected', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            expect(vm.isOnSelectedTrail(options[0], 0)).toBe(false)
        })

        it('returns false immediately when modelValue is not an array in single mode', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, modelValue: 'zh' as any },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            expect(vm.isOnSelectedTrail(options[0], 0)).toBe(false)
        })

        it('applies trail to parent nodes in multiple mode', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, multiple: true, modelValue: [['zh', 'bj', 'hd']] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()
            vm.activePath = ['zh', 'bj']
            await nextTick()

            expect(vm.isOnSelectedTrail(options[0], 0)).toBe(true)
            expect(vm.isOnSelectedTrail(options[0]!.children![0], 1)).toBe(true)
            expect(vm.isOnSelectedTrail(options[0]!.children![0]!.children![0], 2)).toBe(false)
            expect(vm.isOnSelectedTrail(options[1], 0)).toBe(false)
        })

        it('keeps the current item, navigation path, and selected path as separate states', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, modelValue: ['zh', 'bj', 'hd'] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()
            vm.activePath = ['zh', 'bj']
            vm.activeColumnIndex = 1
            vm.activeItemIndex = 0
            await nextTick()

            const rows = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
            const china = rows.find(row => row.textContent?.includes('China'))
            const beijing = rows.find(row => row.textContent?.includes('Beijing'))
            const haidian = rows.find(row => row.textContent?.includes('Haidian'))

            expect(china?.getAttribute('data-active-path')).toBe('')
            expect(china?.getAttribute('data-selected-trail')).toBe('')
            expect(china?.getAttribute('data-highlighted')).toBeNull()
            expect(china?.querySelector('svg')?.getAttribute('data-selected-trail')).toBe('')
            expect(beijing?.getAttribute('data-active-path')).toBe('')
            expect(beijing?.getAttribute('data-highlighted')).toBe('')
            expect(haidian?.getAttribute('aria-selected')).toBe('true')
            expect(haidian?.getAttribute('data-highlighted')).toBeNull()
            expect(haidian?.querySelector('svg')).not.toBeNull()
        })
    })

    describe('multi-select checkbox', () => {
        it('renders Checkbox components in multiple mode using default variant', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, multiple: true, modelValue: [] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            const checkbox = wrapper.findComponent({ name: 'Checkbox' })
            expect(checkbox.exists()).toBe(true)
            // Default variant 的绿色选中背景与匹配前景色都来自 Checkbox 组件自身；
            // Cascader 不应以自定义颜色类覆盖它们。
            const checkboxClass = checkbox.get('[role="checkbox"]').classes().join(' ')
            expect(checkboxClass).toContain('data-[state=checked]:bg-brutal-success')
            expect(checkboxClass).toContain('data-[state=checked]:text-brutal-success-foreground')
            expect(checkboxClass).not.toContain('data-[state=checked]:bg-brutal-bg')
        })

        it('keeps parent aggregate checkbox states independent from the current row', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, multiple: true, modelValue: [['zh', 'bj', 'hd']] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            expect(vm.getCheckboxChecked(options[0], 0)).toBe('indeterminate')
            expect(vm.getCheckboxChecked(options[0]!.children![0], 1)).toBe('indeterminate')
            expect(vm.getCheckboxChecked(options[0]!.children![0]!.children![0], 2)).toBe(true)

            const china = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find(row => row.textContent?.includes('China'))
            const haidian = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find(row => row.textContent?.includes('Haidian'))

            expect(china?.getAttribute('data-highlighted')).toBeNull()
            expect(haidian?.getAttribute('data-highlighted')).toBe('')
        })
    })

    describe('active path restoration on open', () => {
        it('restores activePath to modelValue path when opening dropdown in single mode', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, modelValue: ['zh', 'bj', 'hd'] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            expect(vm.activePath).toEqual(['zh', 'bj', 'hd'])
            expect(vm.activeColumnIndex).toBe(2)
        })

        it('restores activePath to the first selected path when opening dropdown in multiple mode', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, multiple: true, modelValue: [['zh', 'bj', 'hd']] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            expect(vm.activePath).toEqual(['zh', 'bj', 'hd'])
            expect(vm.activeColumnIndex).toBe(2)
        })

        it('opens without a current option when part of the model path is missing', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, modelValue: ['zh', 'nonexistent', 'hd'] },
                attachTo: document.body,
            })
            const trigger = wrapper.get('[role="combobox"]')
            await trigger.trigger('click')

            expect(trigger.attributes('aria-activedescendant')).toBeUndefined()
            expect(findOption('China')?.hasAttribute('data-selected-trail')).toBe(false)
            expect(findOption('Beijing')).toBeUndefined()
        })

        it('keeps the selected marker when the selected item is current', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options, modelValue: ['zh', 'bj', 'hd'] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            vm.activePath = ['zh', 'bj', 'hd']
            vm.activeColumnIndex = 2
            await nextTick()

            const haidian = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find(row => row.textContent?.includes('Haidian'))

            expect(haidian?.getAttribute('aria-selected')).toBe('true')
            expect(haidian?.getAttribute('data-highlighted')).toBe('')
            expect(haidian?.querySelector('svg')).not.toBeNull()
        })
    })

    describe('controlled paths as options change', () => {
        const oldPath = ['p', 'old']
        const firstPath = ['p', 'first']
        const secondPath = ['p', 'second']
        const currentChildren = [
            { value: 'first', label: 'First' },
            { value: 'second', label: 'Second' },
        ]
        const currentOptions = [{ value: 'p', label: 'Parent', children: currentChildren }]
        const fullOptions = [{
            value: 'p',
            label: 'Parent',
            children: [{ value: 'old', label: 'Old' }, ...currentChildren],
        }]

        it('restores a selected leaf as its options arrive while the panel is open', async () => {
            const arrivingOptions = ref<CascaderOption[]>([])
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: arrivingOptions.value, modelValue: firstPath, open: true },
                attachTo: document.body,
            })
            const trigger = wrapper.get('[role="combobox"]')
            expect(trigger.attributes('aria-activedescendant')).toBeUndefined()

            arrivingOptions.value.push({
                value: 'p',
                label: 'Parent',
                children: currentChildren.map(child => ({ ...child })),
            })
            await nextTick()
            expect(trigger.text()).toBe('Parent / First')
            const leaf = findOption('First')
            expect(leaf?.getAttribute('aria-selected')).toBe('true')
            expect(trigger.attributes('aria-activedescendant')).toBe(leaf?.id)
            expect(wrapper.emitted('change')).toBeUndefined()

            findOption('Second')!.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
            await nextTick()
            const children = arrivingOptions.value[0]!.children!
            children.unshift({ value: 'old', label: 'Old' })
            await nextTick()
            expect(trigger.attributes('aria-activedescendant')).toBe(findOption('Second')?.id)
            expect(findOption('First')?.getAttribute('aria-selected')).toBe('true')

            const first = children[1]!
            first.value = 'renamed'
            await nextTick()
            expect(trigger.text()).toBe('Select path...')
            first.value = firstPath[1]!
            await nextTick()
            expect(trigger.text()).toBe('Parent / First')
            expect(trigger.attributes('aria-activedescendant')).toBe(findOption('Second')?.id)
        })

        it('uses a shared sibling lookup for a wide controlled selection and parent toggle', async () => {
            const childCount = 1000
            let reads = 0
            const children = Array.from({ length: childCount }, (_, index) => ({
                get value() {
                    reads++
                    return index
                },
                label: String(index),
            }))
            const paths = Array.from({ length: childCount }, (_, index) => ['wide', index])
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: {
                    options: [{ value: 'wide', label: 'Wide', children }],
                    multiple: true,
                    modelValue: [],
                    open: true,
                },
                attachTo: document.body,
            })
            await nextTick()
            reads = 0
            await wrapper.setProps({ modelValue: paths })
            expect(wrapper.get('[role="combobox"]').text()).toBe(`${childCount} selected`)
            const checkbox = findOption('Wide')?.querySelector<HTMLElement>('[role="checkbox"]')
            expect(checkbox?.getAttribute('aria-checked')).toBe('true')
            const readsPerChildBudget = 10
            expect(reads).toBeLessThan(childCount * readsPerChildBudget)
            checkbox!.click()
            expect(wrapper.emitted('update:modelValue')).toEqual([[[]]])
            await wrapper.setProps({ modelValue: [] })
            checkbox!.click()
            expect(wrapper.emitted('update:modelValue')).toEqual([[[]], [paths]])
        })

        it('hides an incomplete single path until it returns and replaces it on a new selection', async () => {
            const replacement = { value: 'replacement', label: 'Replacement' }
            const updatedOptions = [...currentOptions, replacement]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: fullOptions, modelValue: oldPath, open: false },
                attachTo: document.body,
            })
            const trigger = wrapper.get('[role="combobox"]')
            expect(trigger.text()).toBe('Parent / Old')

            await wrapper.setProps({ options: updatedOptions, open: true })
            expect(trigger.text()).toBe('Select path...')
            expect(findOption('Parent')?.getAttribute('aria-selected')).toBe('false')
            expect(findOption('Parent')?.hasAttribute('data-selected-trail')).toBe(false)

            await wrapper.setProps({ options: fullOptions })
            expect(trigger.text()).toBe('Parent / Old')
            expect(findOption('Parent')?.hasAttribute('data-selected-trail')).toBe(true)
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            expect(wrapper.emitted('change')).toBeUndefined()

            await wrapper.setProps({ options: updatedOptions })
            findOption('Replacement')!.click()
            expect(wrapper.emitted('update:modelValue')).toEqual([[[replacement.value]]])
            expect(wrapper.emitted('change')).toEqual([[[replacement.value]]])
        })

        it('summarizes current paths and only changes available leaves on a parent toggle', async () => {
            const selectedPaths = [oldPath, firstPath, secondPath]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: fullOptions, multiple: true, modelValue: selectedPaths },
                attachTo: document.body,
            })
            const trigger = wrapper.get('[role="combobox"]')
            const parentCheckbox = () => findOption('Parent')?.querySelector<HTMLElement>('[role="checkbox"]')
            expect(trigger.text()).toBe('3 selected')
            await wrapper.setProps({ options: currentOptions })
            expect(trigger.text()).toBe('Parent / First, Parent / Second')
            await trigger.trigger('click')
            expect(trigger.attributes('aria-activedescendant')).toBe(findOption('First')?.id)
            expect(parentCheckbox()?.getAttribute('aria-checked')).toBe('true')

            findOption('Parent')!.click()
            expect(wrapper.emitted('update:modelValue')).toEqual([[[oldPath]]])
            await wrapper.setProps({ modelValue: [oldPath] })
            expect(parentCheckbox()?.getAttribute('aria-checked')).toBe('false')
            expect(findOption('Parent')?.hasAttribute('data-selected-trail')).toBe(false)
            expect(trigger.text()).toBe('Select path...')

            parentCheckbox()!.click()
            expect(wrapper.emitted('update:modelValue')).toEqual([[[oldPath]], [selectedPaths]])
            expect(wrapper.emitted('change')).toEqual([[[oldPath]], [selectedPaths]])
            await wrapper.setProps({ modelValue: selectedPaths, options: fullOptions })
            expect(trigger.text()).toBe('3 selected')
            expect(parentCheckbox()?.getAttribute('aria-checked')).toBe('true')
            expect(findOption('Old')?.getAttribute('aria-selected')).toBe('true')
            expect(wrapper.emitted('change')).toHaveLength(2)
        })

        it('clears even when all model paths are temporarily unavailable', async () => {
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: currentOptions, multiple: true, modelValue: [oldPath], clearable: true },
                attachTo: document.body,
            })
            const trigger = wrapper.get('[role="combobox"]')
            expect(trigger.text()).toBe('Select path...')
            trigger.element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
            await nextTick()
            await wrapper.get('button[aria-label="Clear"]').trigger('click')
            expect(wrapper.emitted('update:modelValue')).toEqual([[[]]])
            expect(wrapper.emitted('change')).toEqual([[[]]])
            await wrapper.setProps({ modelValue: [], options: fullOptions })
            expect(trigger.text()).toBe('Select path...')
        })

        it('renders and toggles a parent path independently in strict mode', async () => {
            const parentPath = ['p']
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: currentOptions, multiple: true, modelValue: [parentPath, firstPath], open: true },
                attachTo: document.body,
            })
            const trigger = wrapper.get('[role="combobox"]')
            const parentCheckbox = () => findOption('Parent')?.querySelector('[role="checkbox"]')
            await nextTick()
            expect(trigger.text()).toBe('Parent / First')
            expect(findOption('Parent')?.getAttribute('aria-selected')).toBe('false')
            expect(parentCheckbox()?.getAttribute('aria-checked')).toBe('mixed')

            await wrapper.setProps({ checkStrictly: true })
            expect(trigger.text()).toBe('Parent, Parent / First')
            expect(findOption('Parent')?.getAttribute('aria-selected')).toBe('true')
            expect(parentCheckbox()?.getAttribute('aria-checked')).toBe('true')
            expect(findOption('First')?.getAttribute('aria-selected')).toBe('true')
            expect(wrapper.emitted('change')).toBeUndefined()

            findOption('Parent')!.click()
            expect(wrapper.emitted('update:modelValue')).toEqual([[[firstPath]]])
        })
    })

    describe('keyboard navigation and disabled options', () => {
        it('does not preset active item when opening without a value', async () => {
            // 无选中值时 activeItemIndex 应为 -1：实际焦点在触发按钮上，
            // aria-activedescendant 应保持 undefined，直到用户真正开始导航
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            expect(vm.activeItemIndex).toBe(-1)
        })

        it('skips disabled items during ArrowDown/ArrowUp navigation', async () => {
            const withDisabled: CascaderOption[] = [
                { value: 'a', label: 'A' },
                { value: 'b', label: 'B', disabled: true },
                { value: 'c', label: 'C' },
            ]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: withDisabled },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()
            vm.activeColumnIndex = 0
            vm.activeItemIndex = -1

            // 直接调用 handleKeyDown：happy-dom 中 trigger('keydown') 会触发 reka 的
            // focusOutside dismiss（测试环境假象），绕过以聚焦于导航逻辑本身
            const key = (k: string) => ({ key: k, preventDefault: () => {} }) as any

            // 从 -1 起 ArrowDown 落到第一个非 disabled 项
            vm.handleKeyDown(key('ArrowDown'))
            expect(vm.activeItemIndex).toBe(0)

            // 再 ArrowDown：跳过 disabled 的 'b'，落到 'c'
            vm.handleKeyDown(key('ArrowDown'))
            expect(vm.activeItemIndex).toBe(2)

            // ArrowUp 从 2 回退：跳过 'b'，回到 'a'
            vm.handleKeyDown(key('ArrowUp'))
            expect(vm.activeItemIndex).toBe(0)
        })

        it('clears highlight when the whole column is disabled', async () => {
            // 全列均为 disabled 时，ArrowDown 不应停留在原 disabled 项（高亮与
            // activePath 均无变化的「无响应」），而应返回 -1 清除高亮，让焦点
            // 保持在触发按钮（aria-activedescendant 回到 undefined）
            const allDisabled: CascaderOption[] = [
                { value: 'a', label: 'A', disabled: true },
                { value: 'b', label: 'B', disabled: true },
            ]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: allDisabled },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()
            vm.activeColumnIndex = 0
            vm.activeItemIndex = 0

            const key = (k: string) => ({ key: k, preventDefault: () => {} }) as any
            vm.handleKeyDown(key('ArrowDown'))
            expect(vm.activeItemIndex).toBe(-1)
        })

        it('enters the first enabled child and exposes disabled option semantics', async () => {
            const nestedOptions: CascaderOption[] = [
                {
                    value: 'root',
                    label: 'Root',
                    children: [
                        { value: 'blocked', label: 'Blocked child', disabled: true },
                        { value: 'ready', label: 'Ready child' },
                    ],
                },
            ]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: nestedOptions },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            const key = (k: string) => ({ key: k, preventDefault: () => {} }) as any
            vm.handleKeyDown(key('ArrowDown'))
            vm.handleKeyDown(key('ArrowRight'))
            await nextTick()

            const blockedOption = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find((item) => item.textContent?.includes('Blocked child'))
            const activeDescendant = document.getElementById(wrapper.find('[role="combobox"]').attributes('aria-activedescendant')!)

            expect(vm.activeColumnIndex).toBe(1)
            expect(vm.activeItemIndex).toBe(1)
            expect(vm.activePath).toEqual(['root', 'ready'])
            expect(blockedOption?.getAttribute('aria-disabled')).toBe('true')
            expect(activeDescendant?.textContent).toContain('Ready child')
            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('moves the active descendant when the active option becomes disabled', async () => {
            const changingOptions = ref<CascaderOption[]>([
                {
                    value: 'root',
                    label: 'Root',
                    children: [
                        { value: 'ready', label: 'Ready child' },
                        { value: 'next', label: 'Next child' },
                    ],
                },
            ])
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: changingOptions.value, modelValue: ['root', 'ready'], open: true },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            await nextTick()
            vm.activeColumnIndex = 1
            vm.activeItemIndex = 0
            vm.activePath = ['root', 'ready']
            await nextTick()

            changingOptions.value[0]!.children![0]!.disabled = true
            await nextTick()

            const readyOption = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find((item) => item.textContent?.includes('Ready child'))
            const activeDescendant = document.getElementById(wrapper.find('[role="combobox"]').attributes('aria-activedescendant')!)

            expect(vm.activeItemIndex).toBe(1)
            expect(vm.activePath).toEqual(['root', 'next'])
            expect(readyOption?.getAttribute('aria-disabled')).toBe('true')
            expect(activeDescendant?.textContent).toContain('Next child')
            expect(wrapper.props()).toMatchObject({ modelValue: ['root', 'ready'] })
            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('keeps enabled descendants reachable beneath a disabled parent', async () => {
            const changingOptions = ref<CascaderOption[]>([
                {
                    value: 'root',
                    label: 'Root',
                    children: [{ value: 'ready', label: 'Ready child' }],
                },
            ])
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: changingOptions.value, open: true },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.activeColumnIndex = 0
            vm.activeItemIndex = 0
            vm.activePath = ['root']

            changingOptions.value[0]!.disabled = true
            await nextTick()

            expect(vm.activeItemIndex).toBe(-1)
            expect(vm.activePath).toEqual(['root'])
            vm.handleKeyDown(({ key: 'ArrowRight', preventDefault: () => {} }) as any)
            await nextTick()
            const activeDescendant = document.getElementById(wrapper.find('[role="combobox"]').attributes('aria-activedescendant')!)

            expect(vm.activeColumnIndex).toBe(1)
            expect(vm.activeItemIndex).toBe(0)
            expect(vm.activePath).toEqual(['root', 'ready'])
            expect(activeDescendant?.textContent).toContain('Ready child')

            vm.handleKeyDown(({ key: 'Enter', preventDefault: () => {} }) as any)
            expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual(['root', 'ready'])
        })

        it('keeps empty and all-disabled child columns within navigation bounds', async () => {
            const nestedOptions: CascaderOption[] = [
                { value: 'empty', label: 'Empty', children: [] },
                {
                    value: 'all-disabled',
                    label: 'All disabled',
                    children: [
                        { value: 'blocked-a', label: 'Blocked A', disabled: true },
                        { value: 'blocked-b', label: 'Blocked B', disabled: true },
                    ],
                },
            ]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: nestedOptions },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.open = true
            await nextTick()

            const key = (k: string) => ({ key: k, preventDefault: () => {} }) as any
            vm.handleKeyDown(key('ArrowDown'))
            vm.handleKeyDown(key('ArrowRight'))
            expect(vm.activeColumnIndex).toBe(0)

            vm.handleKeyDown(key('ArrowDown'))
            vm.handleKeyDown(key('ArrowRight'))
            await nextTick()
            expect(vm.activeColumnIndex).toBe(1)
            expect(vm.activeItemIndex).toBe(-1)
            expect(wrapper.find('[role="combobox"]').attributes('aria-activedescendant')).toBeUndefined()

            vm.handleKeyDown(key('ArrowLeft'))
            expect(vm.activeColumnIndex).toBe(0)
            expect(vm.activeItemIndex).toBe(1)
            expect(vm.activePath).toEqual(['all-disabled'])
        })

        it('does not select disabled descendant leaves when checking a parent', async () => {
            const withDisabledLeaf: CascaderOption[] = [
                {
                    value: 'p',
                    label: 'Parent',
                    children: [
                        { value: 'ok', label: 'OK' },
                        { value: 'no', label: 'Disabled', disabled: true },
                    ],
                },
            ]
            wrapper = mount(Cascader, {
                ...localeProvide,
                props: { options: withDisabledLeaf, multiple: true, modelValue: [] },
                attachTo: document.body,
            })
            const vm = wrapper.vm as any
            vm.activePath = ['p']
            vm.toggleCheckbox(withDisabledLeaf[0], 0, true)
            expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([['p', 'ok']])
        })
    })
})
