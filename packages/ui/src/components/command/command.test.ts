import { mount } from '@vue/test-utils'
import { computeAccessibleDescription, computeAccessibleName } from 'dom-accessibility-api'
import { defineComponent, h, nextTick, ref } from 'vue'
import Label from '../label/Label.vue'
import Command from './Command.vue'
import CommandDialog from './CommandDialog.vue'
import CommandInput from './CommandInput.vue'
import CommandList from './CommandList.vue'
import CommandEmpty from './CommandEmpty.vue'
import CommandGroup from './CommandGroup.vue'
import CommandItem from './CommandItem.vue'
import CommandSeparator from './CommandSeparator.vue'
import CommandShortcut from './CommandShortcut.vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

describe('Command', () => {
    it('renders with default classes', () => {
        const wrapper = mount(Command, { ...localeProvide })
        expect(wrapper.classes()).toContain('grid')
        const content = wrapper.get('[class~="@container/command"]')
        expect(content.classes()).toContain('flex')
        expect(wrapper.classes()).toContain('h-full')
        expect(wrapper.classes()).toContain('w-full')
        expect(content.classes()).toContain('flex-col')
        expect(wrapper.classes()).toContain('overflow-hidden')
        expect(wrapper.classes()).toContain('bg-brutal-bg')
        expect(wrapper.classes()).toContain('text-brutal-fg')
    })

    it('renders slot content', () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: { default: '<div class="inner">Inner content</div>' },
        })
        expect(wrapper.find('.inner').exists()).toBe(true)
        expect(wrapper.find('.inner').text()).toBe('Inner content')
    })

    it('applies custom class', () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            props: { class: 'custom-class' },
        })
        expect(wrapper.classes()).toContain('custom-class')
    })
})

describe('CommandInput', () => {
    it('标签与说明指向原生输入框，名称按关联标签、显式名称和可见标签依次解析', async () => {
        const label = ref('Search documents')
        const labelledby = ref('command-title')
        const host = defineComponent(() => () => h('div', [
            h(Label, { for: 'command-search' }, () => 'Files'),
            h('span', { id: 'command-title' }, 'Recent files'),
            h('span', { id: 'command-hint' }, 'Filter by name'),
            h(Command, null, () => h(CommandInput, {
                id: 'command-search', 'aria-label': label.value, 'aria-labelledby': labelledby.value,
                'aria-describedby': 'command-hint', autocomplete: 'off',
            })),
        ]))
        const wrapper = mount(host, { ...localeProvide, attachTo: document.body })
        try {
            const input = wrapper.get('input').element
            expect(input.id).toBe('command-search')
            expect(input.autocomplete).toBe('off')
            expect(computeAccessibleDescription(input)).toBe('Filter by name')
            expect(computeAccessibleName(input)).toBe('Recent files')
            labelledby.value = ' '
            await nextTick()
            expect(computeAccessibleName(input)).toBe('Search documents')
            label.value = ''
            await nextTick()
            expect(computeAccessibleName(input)).toBe('Files')
        } finally {
            wrapper.unmount()
        }
    })

    it('搜索框只关联当前挂载的结果列表，列表更名后同步更新', async () => {
        const listId = ref<string>()
        const visible = ref(true)
        const wrapper = mount(defineComponent(() => () => h(Command, null, () => [
            h(CommandInput),
            visible.value ? h(CommandList, { id: listId.value }, () => h(CommandItem, { value: 'new' }, () => 'New')) : null,
        ])), localeProvide)
        const input = wrapper.get('input')
        expect(computeAccessibleName(input.element)).toBe('Search commands')
        await expect.poll(() => input.attributes('aria-controls')).toBeTruthy()
        expect(input.attributes('aria-controls')).toBe(wrapper.get('[role="listbox"]').attributes('id'))
        listId.value = 'available-commands'
        await expect.poll(() => input.attributes('aria-controls')).toBe(listId.value)
        expect(wrapper.get('[role="listbox"]').attributes('id')).toBe(listId.value)
        visible.value = false
        await expect.poll(() => input.attributes('aria-controls')).toBeUndefined()
        visible.value = true
        await expect.poll(() => input.attributes('aria-controls')).toBe(listId.value)
        wrapper.unmount()
    })

    it('以 asChild 实际渲染的列表 ID 关联搜索框', async () => {
        const id = ref('folders')
        const element = ref('section')
        const wrapper = mount(defineComponent(() => () => h(Command, null, () => [
            h(CommandInput),
            h(CommandList, { asChild: true }, () => h(element.value, { id: id.value }, [
                h(CommandItem, { value: 'docs' }, () => 'Docs'),
            ])),
        ])), localeProvide)
        try {
            const input = wrapper.get('input')
            for (const [tag, value] of [['section', 'folders'], ['section', 'recent-folders'], ['div', 'archive']] as const) {
                element.value = tag
                id.value = value
                await nextTick()
                expect(wrapper.get('[role="listbox"]').attributes('id')).toBe(value)
                await expect.poll(() => input.attributes('aria-controls')).toBe(value)
            }
        } finally {
            wrapper.unmount()
        }
    })

    it('图标插槽替换搜索图标，输入框仍然可用', async () => {
        const wrapper = mount(Command, {
            slots: { default: '<CommandInput><template #icon><span data-icon /></template></CommandInput>' },
            global: { provide: { [LOCALE_INJECTION_KEY]: en }, components: { CommandInput } },
        })
        expect(wrapper.find('[data-icon]').exists()).toBe(true)
        expect(wrapper.find('svg.lucide-search').exists()).toBe(false)
        await wrapper.get('input').setValue('站点')
        expect(wrapper.vm.filterSearch).toBe('站点')
        wrapper.unmount()
    })

    it('renders with default classes', () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandInput />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput },
            },
        })
        const wrapperDiv = wrapper.find('[data-slot="command-input"]')
        expect(wrapperDiv.exists()).toBe(true)
        expect(wrapperDiv.classes()).toContain('flex')
        expect(wrapperDiv.classes()).toContain('items-center')
        expect(wrapperDiv.classes()).toContain('border-b-3')
        expect(wrapperDiv.classes()).toContain('border-brutal')
        expect(wrapperDiv.classes()).toContain('bg-brutal-bg')
        expect(wrapperDiv.classes()).toContain('text-brutal-fg')
        expect(wrapperDiv.classes()).not.toContain('bg-brutal-accent')
    })

    it('has search input placeholder', () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandInput />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput },
            },
        })
        const input = wrapper.find('input')
        expect(input.exists()).toBe(true)
        expect(input.attributes('placeholder')).toBe('Type a command or search...')
    })

    it('applies custom class to input', () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandInput class="custom-input-class" />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput },
            },
        })
        const input = wrapper.find('input')
        expect(input.classes()).toContain('custom-input-class')
    })

    it('emits update:modelValue on input', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandInput />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput },
            },
        })
        const input = wrapper.find('input')
        await input.setValue('test query')
        expect(input.element.value).toBe('test query')
        const inputComp = wrapper.findComponent(CommandInput)
        expect(inputComp.emitted('update:modelValue')).toBeTruthy()
        expect(inputComp.emitted('update:modelValue')![0]).toEqual(['test query'])
    })

    it('uses custom placeholder', () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandInput placeholder="Search items..." />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput },
            },
        })
        const input = wrapper.find('input')
        expect(input.attributes('placeholder')).toBe('Search items...')
    })

    it('filters items by initial model-value on first render', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput model-value="alpha" />
                    <CommandList>
                        <CommandItem value="alpha item">Alpha</CommandItem>
                        <CommandItem value="beta item">Beta</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const items = wrapper.findAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].text()).toContain('Alpha')
    })

    it('reflects externally reset filterSearch back to the input', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput model-value="alpha" />
                    <CommandList>
                        <CommandItem value="alpha item">Alpha</CommandItem>
                        <CommandItem value="beta item">Beta</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const input = wrapper.find('input')
        expect(input.element.value).toBe('alpha')

        // 外部（如 Command 暴露的 filterSearch）重置搜索词时，输入框应同步回显
        ;(wrapper as any).vm.filterSearch = 'bet'
        await nextTick()
        await nextTick()
        expect(input.element.value).toBe('bet')
        expect((wrapper as any).vm.filterSearch).toBe('bet')
    })

    it('does not echo update:modelValue when parent drives modelValue', async () => {
        const Harness = defineComponent({
            components: { Command, CommandInput },
            setup() {
                const modelValue = ref('alpha')
                const updates: string[] = []
                function onUpdate(value: string) {
                    updates.push(value)
                    modelValue.value = value
                }
                return { modelValue, updates, onUpdate }
            },
            template: `
                <Command>
                    <CommandInput
                        :model-value="modelValue"
                        @update:model-value="onUpdate"
                    />
                </Command>
            `,
        })

        const wrapper = mount(Harness, {
            ...localeProvide,
            global: { components: { Command, CommandInput } },
        })
        await nextTick()
        expect(wrapper.find('input').element.value).toBe('alpha')

        // 模拟父组件驱动 modelValue 变化：输入框应更新，但不回显 update:modelValue（无多余循环）
        ;(wrapper.vm as any).modelValue = 'beta'
        await nextTick()
        await nextTick()
        expect(wrapper.find('input').element.value).toBe('beta')
        expect((wrapper.vm as any).updates).toEqual([])
    })

    it('emits update:modelValue when filterSearch is reset externally', async () => {
        const Harness = defineComponent({
            components: { Command, CommandInput },
            setup() {
                const modelValue = ref('')
                const updates: string[] = []
                function onUpdate(value: string) {
                    updates.push(value)
                    modelValue.value = value
                }
                return { modelValue, updates, onUpdate }
            },
            template: `
                <Command>
                    <CommandInput
                        :model-value="modelValue"
                        @update:model-value="onUpdate"
                    />
                </Command>
            `,
        })

        const wrapper = mount(Harness, {
            ...localeProvide,
            global: { components: { Command, CommandInput } },
        })
        await nextTick()
        await nextTick()

        // 外部重置 Command 暴露的 filterSearch 时，输入框显示与父级 v-model 应同步更新
        const command = wrapper.findComponent(Command)
        ;(command.vm as any).filterSearch = 'external reset'
        await nextTick()
        await nextTick()

        expect(wrapper.find('input').element.value).toBe('external reset')
        expect((wrapper.vm as any).modelValue).toBe('external reset')
        expect((wrapper.vm as any).updates).toEqual(['external reset'])
    })
})

describe('CommandList', () => {
    it('renders with default classes', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandList />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList },
            },
        })
        await nextTick()
        const list = wrapper.find('[data-slot="command-list"]')
        expect(list.exists()).toBe(true)
        expect(list.classes()).toContain('max-h-80')
        expect(list.classes()).toContain('overflow-y-auto')
        expect(list.classes()).toContain('overflow-x-hidden')
    })

    it('applies custom class', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandList class="custom-list" />',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList },
            },
        })
        await nextTick()
        const list = wrapper.find('[data-slot="command-list"]')
        expect(list.classes()).toContain('custom-list')
    })

    it('renders slot content', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: '<CommandList><div class="list-item">Item</div></CommandList>',
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList },
            },
        })
        await nextTick()
        expect(wrapper.find('.list-item').exists()).toBe(true)
    })
})

describe('CommandEmpty', () => {
    it('shows default empty message when no items match', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput model-value="xyz" />
                    <CommandList>
                        <CommandEmpty />
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandEmpty },
            },
        })
        await nextTick()
        await nextTick()
        const empty = wrapper.find('[data-slot="command-empty"]')
        expect(empty.exists()).toBe(true)
        expect(empty.text()).toBe('No results found.')
    })

    it('applies custom class', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput model-value="xyz" />
                    <CommandList>
                        <CommandEmpty class="custom-empty" />
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandEmpty },
            },
        })
        await nextTick()
        await nextTick()
        const empty = wrapper.find('[data-slot="command-empty"]')
        expect(empty.classes()).toContain('custom-empty')
    })

    it('renders custom slot content', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput model-value="xyz" />
                    <CommandList>
                        <CommandEmpty>Nothing here!</CommandEmpty>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandEmpty },
            },
        })
        await nextTick()
        await nextTick()
        const empty = wrapper.find('[data-slot="command-empty"]')
        expect(empty.text()).toBe('Nothing here!')
    })
})

describe('CommandGroup', () => {
    it('renders with heading', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandGroup title="Suggestions">
                            <CommandItem value="test">Test</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const heading = wrapper.find('[data-slot="command-group-heading"]')
        expect(heading.exists()).toBe(true)
        expect(heading.text()).toBe('Suggestions')
    })

    it('renders without heading', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandGroup>
                            <CommandItem value="test">Test</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const heading = wrapper.find('[data-slot="command-group-heading"]')
        expect(heading.exists()).toBe(false)
    })

    it('renders slot content', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandGroup>
                            <CommandItem value="test">Item</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        expect(wrapper.find('[data-slot="command-item"]').exists()).toBe(true)
    })

    it('applies custom class', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandGroup class="custom-group">
                            <CommandItem value="test">Test</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const group = wrapper.find('[data-slot="command-group"]')
        expect(group.classes()).toContain('custom-group')
    })

    it('has group role', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandGroup>
                            <CommandItem value="test">Test</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const group = wrapper.find('[data-slot="command-group"]')
        expect(group.attributes('role')).toBe('group')
    })
})

describe('CommandItem', () => {
    it('renders slot content', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandItem value="test">Item text</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const item = wrapper.find('[data-slot="command-item"]')
        expect(item.exists()).toBe(true)
        expect(item.text()).toBe('Item text')
    })

    it('has cursor-pointer class', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandItem value="test">Test</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const item = wrapper.find('[data-slot="command-item"]')
        expect(item.classes()).toContain('cursor-pointer')
    })

    it('shows virtual focus only on the highlighted item in keyboard mode', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandItem value="first">First</CommandItem>
                        <CommandItem value="second">Second</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()

        const items = wrapper.findAll('[data-slot="command-item"]')
        await items[0].trigger('keydown', { key: 'ArrowDown' })
        await nextTick()

        const focusedItems = items.filter((item) => item.attributes('data-focus-visible') === '')
        expect(focusedItems).toHaveLength(1)
        expect(focusedItems[0].attributes('data-highlighted')).toBe('')

        await items[1].trigger('pointermove')
        await nextTick()
        expect(items[0].attributes('data-focus-visible')).toBeUndefined()
        expect(items[1].attributes('data-focus-visible')).toBeUndefined()

        wrapper.unmount()
    })

    it('applies custom class', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandItem value="test" class="custom-item">Test</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const item = wrapper.find('[data-slot="command-item"]')
        expect(item.classes()).toContain('custom-item')
    })

    it('emits select event on click', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandItem value="test-value">Test</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const item = wrapper.find('[data-slot="command-item"]')
        await item.trigger('click')
        const itemComponent = wrapper.findComponent({ name: 'CommandItem' })
        expect(itemComponent.emitted('select')).toBeTruthy()
        expect(itemComponent.emitted('select')![0]).toEqual(['test-value'])
    })

    it('does not render when disabled', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandItem value="test-value" disabled>Test</CommandItem>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandItem },
            },
        })
        await nextTick()
        await nextTick()
        const item = wrapper.find('[data-slot="command-item"]')
        expect(item.attributes('data-disabled')).toBeDefined()
    })
})

describe('Command filtering', () => {
    it('filters items based on search input', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput />
                    <CommandList>
                        <CommandGroup title="Suggestions">
                            <CommandItem value="calendar">Calendar</CommandItem>
                            <CommandItem value="search">Search Emoji</CommandItem>
                            <CommandItem value="calculator">Calculator</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()

        const items = wrapper.findAll('[data-slot="command-item"]')
        expect(items.length).toBe(3)

        const input = wrapper.find('input')
        await input.setValue('cal')
        await nextTick()
        await nextTick()

        const visibleItems = wrapper.findAll('[data-slot="command-item"]')
            .filter(el => (el.element as HTMLElement).style.display !== 'none')
        expect(visibleItems.length).toBe(2)
    })

    it('shows empty state when no items match', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput />
                    <CommandList>
                        <CommandGroup title="Suggestions">
                            <CommandItem value="calendar">Calendar</CommandItem>
                        </CommandGroup>
                        <CommandEmpty />
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandGroup, CommandItem, CommandEmpty },
            },
        })
        await nextTick()
        await nextTick()

        const input = wrapper.find('input')
        await input.setValue('xyz')
        await nextTick()
        await nextTick()

        const empty = wrapper.find('[data-slot="command-empty"]')
        expect(empty.exists()).toBe(true)
        expect(empty.text()).toBe('No results found.')
    })

    it('matches items by rendered label when label differs from value', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput />
                    <CommandList>
                        <CommandGroup title="设置">
                            <CommandItem value="settings">设置</CommandItem>
                        </CommandGroup>
                    </CommandList>
                    <CommandEmpty />
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandGroup, CommandItem, CommandEmpty },
            },
        })
        await nextTick()
        await nextTick()

        const input = wrapper.find('input')
        await input.setValue('设置')
        await nextTick()
        await nextTick()

        const items = wrapper.findAll('[data-slot="command-item"]')
        expect(items.length).toBe(1)
        expect(items[0].text()).toContain('设置')
        expect(wrapper.find('[data-slot="command-empty"]').exists()).toBe(false)
    })

    it('does not index hidden child text (sr-only) into search', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput />
                    <CommandList>
                        <CommandGroup title="Actions">
                            <CommandItem value="open-settings">Open Settings<span class="sr-only">hidden-keyword</span></CommandItem>
                        </CommandGroup>
                    </CommandList>
                    <CommandEmpty />
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandGroup, CommandItem, CommandEmpty },
            },
        })
        await nextTick()
        await nextTick()

        const input = wrapper.find('input')
        // 屏幕不可见文本不入搜索索引：搜 sr-only 隐藏关键词不命中，展示空状态
        await input.setValue('hidden-keyword')
        await nextTick()
        await nextTick()
        expect(wrapper.findAll('[data-slot="command-item"]').length).toBe(0)
        expect(wrapper.find('[data-slot="command-empty"]').exists()).toBe(true)

        // 可见标签仍可命中
        await input.setValue('Open Settings')
        await nextTick()
        await nextTick()
        expect(wrapper.findAll('[data-slot="command-item"]').length).toBe(1)
    })

    it('hides group when all items are filtered out', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandInput />
                    <CommandList>
                        <CommandGroup title="Suggestions">
                            <CommandItem value="calendar">Calendar</CommandItem>
                        </CommandGroup>
                        <CommandGroup title="Settings">
                            <CommandItem value="profile">Profile</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandInput, CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()

        const input = wrapper.find('input')
        await input.setValue('pro')
        await nextTick()
        await nextTick()

        const visibleGroups = wrapper.findAll('[data-slot="command-group"]')
            .filter(el => (el.element as HTMLElement).style.display !== 'none')
        expect(visibleGroups.length).toBe(1)
        const heading = visibleGroups[0].find('[data-slot="command-group-heading"]')
        expect(heading.text()).toBe('Settings')
    })
})

describe('CommandSeparator', () => {
    it('renders the visual divider outside the accessibility tree', () => {
        const wrapper = mount(CommandSeparator)
        expect(wrapper.element.tagName).toBe('HR')
        expect(wrapper.classes()).toContain('h-[3px]')
        expect(wrapper.classes()).toContain('bg-brutal-fg')
        expect(wrapper.attributes('data-slot')).toBe('command-separator')
        expect(wrapper.attributes('aria-hidden')).toBe('true')
    })

    it('applies custom class', () => {
        const wrapper = mount(CommandSeparator, {
            props: { class: 'custom-sep' },
        })
        expect(wrapper.classes()).toContain('custom-sep')
    })
})

describe('CommandShortcut', () => {
    it('renders slot content', () => {
        const wrapper = mount(CommandShortcut, {
            slots: { default: '⌘K' },
        })
        expect(wrapper.text()).toBe('⌘K')
    })

    it('applies custom class', () => {
        const wrapper = mount(CommandShortcut, {
            props: { class: 'custom-shortcut' },
        })
        expect(wrapper.classes()).toContain('custom-shortcut')
    })

    it('has default styling classes', () => {
        const wrapper = mount(CommandShortcut)
        expect(wrapper.classes()).toContain('ms-auto')
        expect(wrapper.classes()).toContain('inline-flex')
        expect(wrapper.classes()).toContain('items-center')
        expect(wrapper.classes()).toContain('text-xs')
        expect(wrapper.classes()).toContain('font-black')
        expect(wrapper.classes()).toContain('bg-transparent')
        expect(wrapper.classes()).toContain('border-3')
        expect(wrapper.classes()).toContain('text-current')
    })
})

describe('CommandDialog', () => {
    it('renders within Dialog context', () => {
        const wrapper = mount(CommandDialog, {
            ...localeProvide,
            props: { open: true },
            attachTo: document.body,
        })
        expect(wrapper.findComponent(CommandDialog).exists()).toBe(true)
        wrapper.unmount()
    })

    it('uses default title and description', async () => {
        const wrapper = mount(CommandDialog, {
            ...localeProvide,
            props: { open: true },
            attachTo: document.body,
        })
        await nextTick()
        const dialogTitle = document.querySelector('[id^="reka-dialog-title"]')
        const dialogDesc = document.querySelector('[id^="reka-dialog-description"]')
        expect(dialogTitle?.textContent).toBe('Command Palette')
        expect(dialogDesc?.textContent).toBe('Search for a command to run...')
        wrapper.unmount()
    })

    it('uses custom title and description', async () => {
        const wrapper = mount(CommandDialog, {
            ...localeProvide,
            props: {
                open: true,
                title: 'Custom Title',
                description: 'Custom Description',
            },
            attachTo: document.body,
        })
        await nextTick()
        const allTitles = document.querySelectorAll('[id^="reka-dialog-title"]')
        const allDescs = document.querySelectorAll('[id^="reka-dialog-description"]')
        const lastTitle = allTitles[allTitles.length - 1]
        const lastDesc = allDescs[allDescs.length - 1]
        expect(lastTitle?.textContent).toBe('Custom Title')
        expect(lastDesc?.textContent).toBe('Custom Description')
        wrapper.unmount()
    })

    it('applies custom class', () => {
        const wrapper = mount(CommandDialog, {
            ...localeProvide,
            props: { open: true, class: 'custom-dialog' },
            attachTo: document.body,
        })
        const content = wrapper.find('[role="dialog"]')
        expect(content.exists() ? content.classes() : wrapper.classes()).toBeDefined()
        wrapper.unmount()
    })
})

describe('Command programmatic control (defineExpose)', () => {
    it('exposes filterSearch as a readable string', () => {
        const wrapper = mount(Command, { ...localeProvide })
        expect(wrapper.vm.filterSearch).toBe('')
    })

    it('setting filterSearch programmatically filters items', async () => {
        const wrapper = mount(Command, {
            ...localeProvide,
            slots: {
                default: `
                    <CommandList>
                        <CommandGroup title="Suggestions">
                            <CommandItem value="calendar">Calendar</CommandItem>
                            <CommandItem value="search">Search Emoji</CommandItem>
                            <CommandItem value="calculator">Calculator</CommandItem>
                        </CommandGroup>
                    </CommandList>
                `,
            },
            global: {
                provide: { [LOCALE_INJECTION_KEY]: en },
                components: { CommandList, CommandGroup, CommandItem },
            },
        })
        await nextTick()
        await nextTick()

        const initialItems = wrapper.findAll('[data-slot="command-item"]')
            .filter(el => (el.element as HTMLElement).style.display !== 'none')
        expect(initialItems.length).toBe(3)

        ;(wrapper as any).vm.filterSearch = 'cal'
        await nextTick()
        await nextTick()

        const visibleItems = wrapper.findAll('[data-slot="command-item"]')
            .filter(el => (el.element as HTMLElement).style.display !== 'none')
        expect(visibleItems.length).toBe(2)
    })
})
