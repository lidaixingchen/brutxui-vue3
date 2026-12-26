import { mount } from '@vue/test-utils'
import { computeAccessibleName } from 'dom-accessibility-api'
import { defineComponent, h, nextTick, ref } from 'vue'
import TreeSelect from './TreeSelect.vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import type { TreeNode } from './tree-select-types'
import Label from '../label/Label.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const nodes: TreeNode[] = [
    {
        id: '1',
        label: 'Root 1',
        children: [
            { id: '1-1', label: 'Child 1-1' },
            { id: '1-2', label: 'Child 1-2' },
        ],
    },
    {
        id: '2',
        label: 'Root 2',
        children: [
            {
                id: '2-1',
                label: 'Child 2-1',
                children: [
                    { id: '2-1-1', label: 'Grandchild 2-1-1' },
                ],
            },
        ],
    },
    { id: '3', label: 'Leaf Node' },
]

let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
    if (wrapper) {
        wrapper.unmount()
        wrapper = null
    }
    document.body.textContent = ''
})

async function openTreeSelect(w: ReturnType<typeof mount>) {
    const trigger = w.find('[role="combobox"]')
    await trigger.trigger('click')
    await nextTick()
    await nextTick()
}

describe('TreeSelect', () => {
    it('associates a visible label with the trigger and keeps the search name independent', async () => {
        const alternateName = ref('Alternate tree name')
        const Host = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'tree-name-trigger' }, () => 'Visible tree label'),
                h('span', { id: 'tree-alternate-name' }, alternateName.value),
                h(TreeSelect, {
                    nodes,
                    id: 'tree-name-trigger',
                    ariaLabel: 'Explicit tree name',
                    ariaLabelledby: 'tree-alternate-name',
                }),
            ]),
        })
        wrapper = mount(Host, { ...localeProvide, attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#tree-name-trigger')
        const label = document.body.querySelector<HTMLLabelElement>('label[for="tree-name-trigger"]')

        expect(trigger).not.toBeNull()
        expect(computeAccessibleName(trigger!)).toBe('Alternate tree name')
        label?.click()
        expect(document.activeElement).toBe(trigger)

        alternateName.value = 'Updated tree name'
        await nextTick()
        expect(computeAccessibleName(trigger!)).toBe('Updated tree name')

        if (trigger?.getAttribute('aria-expanded') !== 'true') await openTreeSelect(wrapper)
        const search = document.body.querySelector<HTMLInputElement>('input[type="text"]')
        expect(search).not.toBeNull()
        expect(computeAccessibleName(search!)).toBe('Search nodes')
        const tree = document.body.querySelector<HTMLElement>('[role="tree"]')!
        expect(tree.id).toBeTruthy()
        expect(trigger!.getAttribute('aria-controls')).toBe(tree.id)
        expect(search!.getAttribute('aria-controls')).toBe(tree.id)
        expect(computeAccessibleName(tree)).toBe('Updated tree name')
        const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
        expect(dialog?.getAttribute('aria-labelledby')).toBe('tree-alternate-name')
        expect(computeAccessibleName(dialog!)).toBe('Updated tree name')
    })

    it('树列表沿用触发器的显式名称、外部标签或占位名称', async () => {
        const ExplicitHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'tree-name-trigger' }, () => 'Visible tree label'),
                h(TreeSelect, { nodes, id: 'tree-name-trigger', ariaLabel: 'Explicit tree name' }),
            ]),
        })
        wrapper = mount(ExplicitHost, { ...localeProvide, attachTo: document.body })
        expect(computeAccessibleName(document.body.querySelector('#tree-name-trigger')!)).toBe('Explicit tree name')
        await openTreeSelect(wrapper)
        expect(computeAccessibleName(document.body.querySelector('[role="tree"]')!)).toBe('Explicit tree name')
        wrapper.unmount()

        const LabelHost = defineComponent({
            setup: () => () => h('div', [
                h(Label, { for: 'tree-name-trigger' }, () => 'Visible tree label'),
                h(TreeSelect, { nodes, id: 'tree-name-trigger' }),
            ]),
        })
        wrapper = mount(LabelHost, { ...localeProvide, attachTo: document.body })
        const trigger = document.body.querySelector<HTMLButtonElement>('#tree-name-trigger')
        expect(computeAccessibleName(trigger!)).toBe('Visible tree label')
        await openTreeSelect(wrapper)
        expect(computeAccessibleName(document.body.querySelector('[role="tree"]')!)).toBe('Visible tree label')
        wrapper.unmount()

        wrapper = mount(TreeSelect, { ...localeProvide, props: { nodes }, attachTo: document.body })
        const fallbackTrigger = document.body.querySelector<HTMLButtonElement>('[role="combobox"]')
        expect(fallbackTrigger?.getAttribute('title')).toBe('Select node...')
        expect(computeAccessibleName(fallbackTrigger!)).toBe('Select node...')
        await openTreeSelect(wrapper)
        expect(computeAccessibleName(document.body.querySelector('[role="tree"]')!)).toBe('Select node...')
    })

    it('renders with nodes prop', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.exists()).toBe(true)
    })

    it('applies custom class', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, class: 'custom-tree-select' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).toContain('custom-tree-select')
    })

    it('shows placeholder text', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, placeholder: 'Pick a node...' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Pick a node...')
    })

    it('shows default placeholder text', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Select node...')
    })

    it('shows selected node label in single mode', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, modelValue: '1-1' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('Child 1-1')
    })

    it('is disabled when disabled prop is true', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, disabled: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.attributes('aria-disabled')).toBe('true')
        expect(trigger.attributes('tabindex')).toBe('-1')
    })

    it('does not open when disabled', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, disabled: true },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')

        await trigger.trigger('click')
        await nextTick()

        expect(trigger.attributes('aria-expanded')).toBe('false')
        expect(wrapper.emitted('update:open')).toBeFalsy()
    })

    it('has aria-expanded attribute', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.attributes('aria-expanded')).toBeDefined()
    })

    it('applies muted foreground class when no value selected', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).toContain('text-brutal-muted-foreground')
    })

    it('does not apply muted foreground class when value is selected', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, modelValue: '1-1' },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.classes()).not.toContain('text-brutal-muted-foreground')
    })

    it('supports clearable in single mode', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, modelValue: '1-1', clearable: true },
            attachTo: document.body,
        })
        const clearButton = wrapper.get('button[aria-label="Clear"]')
        expect(clearButton.attributes('type')).toBe('button')
        await clearButton.trigger('click')
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([undefined])
    })

    it('shows selected count in multiple mode when exceeding maxDisplay', () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, multiple: true, modelValue: ['1-1', '1-2', '3'], maxDisplay: 2 },
            attachTo: document.body,
        })
        const trigger = wrapper.find('[role="combobox"]')
        expect(trigger.text()).toContain('3 selected')
    })

    it('supports clearable in multiple mode', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, multiple: true, modelValue: ['1-1', '1-2'], clearable: true },
            attachTo: document.body,
        })
        const clearButton = wrapper.get('button[aria-label="Clear"]')
        expect(clearButton.attributes('type')).toBe('button')
        await clearButton.trigger('click')
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0]).toEqual([[]])
    })

    it('opens dropdown when clicked', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const tree = document.body.querySelector('[role="tree"]')
        expect(tree).toBeTruthy()
    })

    it('shows search input when searchable is true', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, searchable: true },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const input = document.body.querySelector('input[type="text"]')
        expect(input).toBeTruthy()
    })

    it('filters nodes by search query', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, searchable: true },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
        expect(input).toBeTruthy()
        input.value = 'Leaf'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('Leaf Node')
    })

    it('shows empty text when no nodes match search', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, searchable: true, emptyText: 'Nothing found!' },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
        input.value = 'xyz'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('Nothing found!')
    })

    it('does not select disabled nodes', async () => {
        const nodesWithDisabled: TreeNode[] = [
            { id: '1', label: 'Enabled', disabled: false },
            { id: '2', label: 'Disabled', disabled: true },
        ]
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes: nodesWithDisabled },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const items = document.body.querySelectorAll('[role="treeitem"]')
        const disabledItem = items[1] as HTMLElement
        disabledItem.click()
        await nextTick()
        expect(wrapper.emitted('update:modelValue')).toBeFalsy()
    })

    it.each(['default', 'primary', 'secondary'] as const)('keeps the selection mark when another %s item is highlighted', async (itemVariant) => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, modelValue: '3', itemVariant },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const selectedItem = document.body.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"] > div')
        const otherItem = document.body.querySelector<HTMLElement>('[role="treeitem"][aria-selected="false"] > div')!
        expect(selectedItem).toBeTruthy()
        otherItem.dispatchEvent(new Event('pointerenter'))
        await nextTick()
        expect(otherItem.hasAttribute('data-highlighted')).toBe(true)
        expect(selectedItem!.hasAttribute('data-highlighted')).toBe(false)
        expect(selectedItem!.querySelector('.lucide-check')).not.toBeNull()
        expect(wrapper.emitted('update:modelValue')).toBeFalsy()
    })

    it('auto-expands ancestors of matched nodes during search', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, searchable: true },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
        input.value = 'Grandchild'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        // 命中节点 2-1-1 的祖先 2 与 2-1 应被自动展开，Grandchild 才会渲染出来
        expect(document.body.textContent).toContain('Grandchild 2-1-1')
    })

    it('keeps a directory that alone matches the query collapsed and unselectable', async () => {
        wrapper = mount(TreeSelect, { ...localeProvide, props: { nodes }, attachTo: document.body })
        await openTreeSelect(wrapper)
        const directory = document.body.querySelector<HTMLElement>('[role="treeitem"]')!
        directory.firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        await nextTick()
        expect(directory.getAttribute('aria-expanded')).toBe('true')

        const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
        input.value = 'ROOT 1'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()

        expect(directory.textContent).toBe('Root 1')
        expect(directory.getAttribute('aria-expanded')).toBe('false')
        expect(directory.getAttribute('aria-controls')).toBeNull()
        expect(directory.getAttribute('aria-disabled')).toBe('true')
        expect(directory.querySelector('.lucide-chevron-right')).toBeNull()
        expect(directory.querySelector('.lucide-folder')).not.toBeNull()
        expect(directory.querySelector('[data-highlighted]')).toBeNull()
        directory.firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        directory.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        await nextTick()
        expect(directory.getAttribute('aria-expanded')).toBe('false')
        expect(directory.getAttribute('aria-selected')).toBe('false')
        expect(wrapper.find('[role="combobox"]').attributes('aria-expanded')).toBe('true')
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        expect(wrapper.emitted('select')).toBeUndefined()

        input.value = ''
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(directory.getAttribute('aria-disabled')).toBeNull()
        expect(directory.getAttribute('aria-expanded')).toBe('true')
        expect(directory.querySelector('.lucide-chevron-right')).not.toBeNull()
    })

    it.each(['clear', 'close'])('expands new search results and restores manual expansion on %s', async (exitSearch) => {
        wrapper = mount(TreeSelect, { ...localeProvide, props: { nodes }, attachTo: document.body })
        await openTreeSelect(wrapper)
        const [manualRoot] = document.body.querySelectorAll<HTMLElement>('[role="treeitem"]')
        manualRoot.firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        await nextTick()
        expect(manualRoot.getAttribute('aria-expanded')).toBe('true')

        const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
        input.value = 'Grandchild'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('Grandchild 2-1-1')
        const incoming = { id: 'incoming', label: 'Grandchild incoming' }
        await wrapper.setProps({ nodes: [...nodes, { id: 'new', label: 'New root', children: [incoming] }] })
        expect(input.value).toBe('Grandchild')
        expect(document.body.textContent).toContain('Grandchild incoming')
        const newRoot = [...document.body.querySelectorAll('[role="treeitem"]')]
            .find(item => item.firstElementChild?.textContent === 'New root')!
        expect(newRoot.getAttribute('aria-expanded')).toBe('true')
        expect(newRoot.querySelector('[role="group"]')?.id).toBe(newRoot.getAttribute('aria-controls'))
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()

        if (exitSearch === 'clear') {
            input.value = ''
            input.dispatchEvent(new Event('input', { bubbles: true }))
            await nextTick()
        } else {
            await wrapper.find('[role="combobox"]').trigger('keydown', { key: 'Escape' })
            await nextTick()
            await openTreeSelect(wrapper)
            expect(document.body.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe('')
        }

        const roots = document.body.querySelectorAll('[role="tree"] > [role="treeitem"]')
        expect(Array.from(roots, root => [
            root.firstElementChild?.textContent,
            root.getAttribute('aria-expanded'),
        ])).toEqual([
            ['Root 1', 'true'],
            ['Root 2', 'false'],
            ['Leaf Node', null],
            ['New root', 'false'],
        ])
        expect(document.body.textContent).toContain('Child 1-1')
        expect(document.body.textContent).not.toContain('Grandchild incoming')
    })

    it('restores original expansion state after clearing search', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, searchable: true },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
        input.value = 'Grandchild'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('Grandchild 2-1-1')

        // 清空搜索后恢复原展开状态（Root 2 折叠），Grandchild 不再可见
        input.value = ''
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).not.toContain('Grandchild 2-1-1')
    })

    it('restores the options and manual expansion when search is disabled with the panel held open', async () => {
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes, searchable: true, open: true },
            attachTo: document.body,
        })
        await nextTick()
        const [manualRoot] = document.body.querySelectorAll<HTMLElement>('[role="treeitem"]')
        manualRoot.firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        await nextTick()

        const input = document.body.querySelector<HTMLInputElement>('input[type="text"]')!
        input.value = 'Grandchild'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await nextTick()
        expect(document.body.textContent).toContain('Grandchild 2-1-1')

        await wrapper.setProps({ searchable: false })
        expect(document.body.querySelector('input[type="text"]')).toBeNull()
        expect(wrapper.get('[role="combobox"]').attributes('aria-expanded')).toBe('true')
        expect(wrapper.emitted('update:open')).toBeUndefined()
        const roots = document.body.querySelectorAll('[role="tree"] > [role="treeitem"]')
        expect(Array.from(roots, root => [
            root.firstElementChild?.textContent,
            root.getAttribute('aria-expanded'),
        ])).toEqual([
            ['Root 1', 'true'],
            ['Root 2', 'false'],
            ['Leaf Node', null],
        ])
        expect(document.body.textContent).toContain('Child 1-1')
        expect(document.body.textContent).not.toContain('Grandchild 2-1-1')

        await wrapper.setProps({ searchable: true })
        expect(document.body.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe('')
    })

    it('skips disabled first node when setting initial focus', async () => {
        const nodesWithDisabledFirst: TreeNode[] = [
            { id: '1', label: 'Disabled Root', disabled: true, children: [{ id: '1-1', label: 'Child' }] },
            { id: '2', label: 'Enabled Root' },
        ]
        wrapper = mount(TreeSelect, {
            ...localeProvide,
            props: { nodes: nodesWithDisabledFirst },
            attachTo: document.body,
        })
        await openTreeSelect(wrapper)
        const items = document.body.querySelectorAll('[role="treeitem"]')
        const enabledItem = Array.from(items).find(el => el.textContent?.includes('Enabled Root'))
        expect(enabledItem?.getAttribute('tabindex')).toBe('0')
        const disabledItem = Array.from(items).find(el => el.textContent?.includes('Disabled Root'))
        expect(disabledItem?.getAttribute('tabindex')).toBe('-1')
    })
})
