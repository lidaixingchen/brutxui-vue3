import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Command from './Command.vue'
import CommandEmpty from './CommandEmpty.vue'
import CommandGroup from './CommandGroup.vue'
import CommandInput from './CommandInput.vue'
import CommandItem from './CommandItem.vue'
import CommandList from './CommandList.vue'
import CommandSeparator from './CommandSeparator.vue'

const options = [
    { value: 'first', label: 'First option' },
    { value: 'second', label: 'Second option' },
    { value: 'third', label: 'Third option' },
]

const selectedValues: string[] = []
let mounted: ReturnType<typeof mount> | undefined

const commandFixture = defineComponent({
    setup: () => () => h(Command, {}, () => [
        h(CommandInput),
        h(CommandList, {}, () => options.map(option => h(
            CommandItem,
            { value: option.value, onSelect: () => selectedValues.push(option.value) },
            () => option.label,
        ))),
    ]),
})

const navigationCases = [
    { key: 'Home', sequence: '{Home}', start: 'Third option', expected: 'First option' },
    { key: 'End', sequence: '{End}', start: 'First option', expected: 'Third option' },
    { key: 'Shift+ArrowDown', sequence: '{Shift>}{ArrowDown}{/Shift}', start: 'First option', expected: 'Second option' },
]

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    selectedValues.length = 0
})

function findItem(label: string): HTMLElement {
    const item = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="command-item"]'))
        .find(element => element.textContent?.trim() === label)
    if (!item) throw new Error(`找不到命令项：${label}`)
    return item
}

describe('Command virtual focus browser behavior', () => {
    it('当前命令动态禁用时交接虚拟焦点并同步禁用语义', async () => {
        const disabled = ref<string[]>([])
        mounted = mount(defineComponent({
            setup: () => () => h(Command, {}, () => [
                h(CommandInput),
                h(CommandList, {}, () => options.map(option => h(CommandItem, {
                    value: option.value,
                    disabled: disabled.value.includes(option.value),
                    onSelect: value => selectedValues.push(value),
                }, () => option.label))),
            ]),
        }))
        const search = page.getByRole('searchbox')
        await search.click()
        await userEvent.keyboard('{Home}{ArrowDown}')
        const input = search.element()
        const current = findItem('Second option')
        expect(input.getAttribute('aria-activedescendant')).toBe(current.id)

        disabled.value = ['second']
        await expect.element(current).toHaveAttribute('aria-disabled', 'true')
        const first = findItem('First option')
        await expect.element(input).toHaveAttribute('aria-activedescendant', first.id)
        expect(first.hasAttribute('data-focus-visible')).toBe(true)
        expect(current.hasAttribute('data-focus-visible')).toBe(false)
        expect(document.activeElement).toBe(input)
        await userEvent.keyboard('{Enter}')
        expect(selectedValues).toEqual(['first'])

        disabled.value = options.map(option => option.value)
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBeNull()
        expect(mounted.element.querySelectorAll('[data-focus-visible], [data-highlighted]')).toHaveLength(0)
        await userEvent.keyboard('{Enter}')
        expect(selectedValues).toEqual(['first'])

        disabled.value = ['first', 'third']
        await expect.element(current).not.toHaveAttribute('aria-disabled', 'true')
        await userEvent.keyboard('{ArrowDown}{Enter}')
        expect(selectedValues).toEqual(['first', 'second'])
    })

    it.each([false, true])('命令选择独立于搜索词并响应列表禁用状态，multiple 为 %s', async multiple => {
        const selected = ref<string | string[] | undefined>(multiple ? [] : undefined)
        const updates: (string | string[] | undefined)[] = []
        const disabled = ref(false)
        mounted = mount(defineComponent({
            setup: () => () => h(Command, {
                multiple,
                modelValue: selected.value,
                disabled: disabled.value,
                'onUpdate:modelValue': value => {
                    selected.value = value
                    updates.push(value)
                },
            }, () => [
                h(CommandInput, { 'aria-label': '筛选操作' }),
                h(CommandList, { 'aria-label': '操作', 'aria-busy': disabled.value }, () =>
                    h(CommandItem, { value: 'open' }, () => '打开')),
            ]),
        }))
        const field = page.getByRole('searchbox', { name: '筛选操作' })
        const list = page.getByRole('listbox', { name: '操作' })
        const item = list.getByRole('option', { name: '打开' })
        await field.fill('打')
        await item.click()
        await expect.element(item).toHaveAttribute('aria-selected', 'true')
        await item.click()
        await expect.element(item).toHaveAttribute('aria-selected', 'false')
        expect(updates).toEqual(multiple ? [['open'], []] : ['open', undefined])
        await expect.element(field).toHaveValue('打')
        disabled.value = true
        await expect.element(field).toBeDisabled()
        await expect.element(item).toHaveAttribute('aria-disabled', 'true')
        await expect.element(list).toHaveAttribute('aria-busy', 'true')
    })

    it('按列表和组标题导航，跨过视觉分隔线并继续按搜索结果选取', async () => {
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('h2', { id: 'command-actions' }, 'Actions'),
                h(Command, {}, () => [
                    h(CommandInput),
                    h(CommandList, { 'aria-labelledby': 'command-actions' }, () => [
                        h(CommandGroup, { title: 'Start' }, () =>
                            h(CommandItem, { value: 'first' }, () => 'First option')),
                        h(CommandSeparator),
                        h(CommandGroup, { title: 'Tools' }, () =>
                            h(CommandItem, { value: 'second', onSelect: value => selectedValues.push(value) }, () => 'Second option')),
                    ]),
                ]),
            ]),
        }))

        const list = page.getByRole('listbox', { name: 'Actions' })
        await expect.element(list.getByRole('group', { name: 'Start' })).toBeVisible()
        await expect.element(list.getByRole('group', { name: 'Tools' })).toBeVisible()
        await expect.element(list.getByRole('separator')).not.toBeInTheDocument()
        const search = page.getByRole('searchbox')
        await search.click()
        await userEvent.keyboard('{Home}{ArrowDown}')
        expect(search.element().getAttribute('aria-activedescendant')).toBe(findItem('Second option').id)
        await search.fill('Sec')
        await expect.element(list.getByRole('option', { name: 'First option' })).not.toBeInTheDocument()
        await userEvent.keyboard('{ArrowDown}{Enter}')
        expect(selectedValues).toEqual(['second'])
    })

    it('列表更新补发的同坐标指针事件保留键盘高亮，鼠标实际移动后恢复悬停', async () => {
        mounted = mount(commandFixture)
        const input = page.getByRole('searchbox').element()
        const first = findItem('First option')
        const second = findItem('Second option')
        const last = findItem('Third option')
        const start = first.getBoundingClientRect()
        const move = (target: HTMLElement, x: number) => target.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true,
            pointerType: 'mouse',
            clientX: x,
            clientY: start.top,
        }))
        input.focus()
        move(first, start.left)
        await userEvent.keyboard('{End}')
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(last.id)

        move(second, start.left)
        await nextTick()
        expect(input.getAttribute('aria-activedescendant')).toBe(last.id)
        expect(last.hasAttribute('data-focus-visible')).toBe(true)
        await userEvent.keyboard('{Enter}')
        expect(selectedValues).toEqual(['third'])

        move(second, start.right)
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(second.id)
        expect(second.hasAttribute('data-focus-visible')).toBe(false)
    })

    it('搜索结果缩短时同坐标离开事件保留当前结果，移出面板后释放高亮', async () => {
        mounted = mount(commandFixture)
        await nextTick()
        const search = page.getByRole('searchbox')
        const root = mounted.element
        const last = findItem('Third option')
        const bounds = last.getBoundingClientRect()
        expect(bounds.width).toBeGreaterThan(0)
        const pointer = { pointerType: 'mouse', clientX: bounds.left, clientY: bounds.top }
        last.dispatchEvent(new PointerEvent('pointermove', { ...pointer, bubbles: true }))
        await search.fill('Second')
        const next = findItem('Second option')
        await expect.poll(() => search.element().getAttribute('aria-activedescendant')).toBe(next.id)
        root.dispatchEvent(new PointerEvent('pointerleave', pointer))
        await nextTick()
        expect(search.element().getAttribute('aria-activedescendant')).toBe(next.id)
        root.dispatchEvent(new PointerEvent('pointerleave', { ...pointer, clientX: bounds.right }))
        await expect.poll(() => search.element().getAttribute('aria-activedescendant')).toBeFalsy()
    })

    it('搜索快捷键能冒泡到外层，取消导航或确认时保留当前命令', async () => {
        const received: string[] = []
        let cancel = true
        mounted = mount(defineComponent(() => () => h(Command, {}, () => [
            h(CommandInput, { onKeydown: (event: KeyboardEvent) => {
                received.push(event.key)
                if (cancel) event.preventDefault()
            } }),
            h(CommandList, {}, () => options.map(({ value, label }) =>
                h(CommandItem, { value, onSelect: () => selectedValues.push(value) }, () => label))),
        ])))
        const input = document.querySelector<HTMLInputElement>('[role="searchbox"]')!
        input.focus()
        await userEvent.hover(findItem(options[1]!.label))
        const active = () => input.getAttribute('aria-activedescendant')
        await expect.poll(active).toBe(findItem(options[1]!.label).id)
        await userEvent.keyboard('{End}{Enter}')
        expect(received).toEqual(['End', 'Enter'])
        expect(selectedValues).toEqual([])
        expect(active()).toBe(findItem(options[1]!.label).id)
        cancel = false
        const shortcuts: string[] = []
        mounted.element.addEventListener('keydown', event => {
            if (event instanceof KeyboardEvent && event.ctrlKey) shortcuts.push(event.key)
        })
        await userEvent.keyboard('{Control>}{Enter}{/Control}')
        expect(shortcuts).toContain('Enter')
        expect(selectedValues).toEqual([])
        await userEvent.keyboard('{End}{Enter}')
        expect(selectedValues).toEqual([options.at(-1)!.value])
    })

    it.each(navigationCases)('$key navigates from pointer mode and synchronizes virtual focus', async ({ sequence, start, expected }) => {
        mounted = mount(commandFixture)
        const input = document.querySelector<HTMLInputElement>('[role="searchbox"]')
        if (!input) throw new Error('找不到命令搜索框')

        const startItem = findItem(start)
        await userEvent.hover(startItem)
        await expect.poll(() => startItem.hasAttribute('data-highlighted')).toBe(true)
        expect(document.querySelectorAll('[data-focus-visible]')).toHaveLength(0)

        input.focus()
        expect(document.activeElement).toBe(input)
        await userEvent.keyboard(sequence)

        const expectedItem = findItem(expected)
        await expect.poll(() => document.querySelector('[data-slot="command-item"][data-highlighted]')).toBe(expectedItem)
        await expect.poll(() => document.querySelectorAll('[data-focus-visible]')).toHaveLength(1)
        expect(document.querySelector('[data-focus-visible]')).toBe(expectedItem)
        expect(document.querySelectorAll('[data-slot="command-item"][data-highlighted]')).toHaveLength(1)
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(expectedItem.id)
        expect(document.activeElement).toBe(input)
        expect(selectedValues).toEqual([])
    })

    it('indexes one persistent custom slot and updates the navigation collection as its label changes', async () => {
        const query = ref('设置')
        const label = ref('设置')
        const labelId = 'command-custom-label'
        let mounts = 0
        let unmounts = 0
        const CustomLabel = defineComponent({
            setup() {
                onMounted(() => mounts++)
                onUnmounted(() => unmounts++)
                return () => h('span', { id: labelId }, [
                    label.value,
                    h('span', { hidden: true }, '隐藏'),
                    h('span', { 'aria-hidden': 'true' }, '装饰'),
                    h('span', { class: 'sr-only' }, '读屏'),
                ])
            },
        })
        mounted = mount(defineComponent({
            setup: () => () => h(Command, {}, () => [
                h(CommandInput, { modelValue: query.value, 'onUpdate:modelValue': value => { query.value = value } }),
                h(CommandList, {}, () => [
                    h(CommandGroup, { title: '系统' }, () => [
                        h(CommandItem, { value: 'settings', onSelect: value => selectedValues.push(value) }, () => h(CustomLabel)),
                    ]),
                    h(CommandEmpty),
                ]),
            ]),
        }))

        const input = mounted.element.querySelector<HTMLInputElement>('[role="searchbox"]')!
        const group = mounted.element.querySelector<HTMLElement>('[data-slot="command-group"]')!
        const option = () => mounted!.element.querySelector<HTMLElement>('[role="option"]')
        const empty = () => mounted!.element.querySelector('[data-slot="command-empty"]')

        await expect.poll(() => option()?.querySelector('#' + labelId)?.firstChild?.textContent).toBe('设置')
        expect(empty()).toBeNull()
        const originalLabel = document.getElementById(labelId)
        expect(mounts).toBe(1)

        input.focus()
        await userEvent.keyboard('{ArrowDown}')
        expect(input.getAttribute('aria-activedescendant')).toBe(option()!.id)

        for (const hiddenText of ['隐藏', '装饰', '读屏', '偏好']) {
            query.value = hiddenText
            await nextTick()
            await expect.poll(option).toBeNull()
            expect(group.style.display).toBe('none')
            expect(empty()).not.toBeNull()
            expect(input.hasAttribute('aria-activedescendant')).toBe(false)
            await userEvent.keyboard('{ArrowDown}{Enter}')
            expect(selectedValues).toEqual([])
        }
        expect(originalLabel?.closest('[hidden][inert]')?.getAttribute('data-disabled')).toBe('')

        label.value = '偏好'
        await expect.poll(() => option()?.querySelector('#' + labelId)).toBe(originalLabel)
        expect(document.querySelectorAll('#' + labelId)).toHaveLength(1)
        expect(mounts).toBe(1)
        expect(unmounts).toBe(0)
        expect(group.style.display).not.toBe('none')
        expect(empty()).toBeNull()
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(option()!.id)
        await userEvent.keyboard('{Enter}')
        expect(selectedValues).toEqual(['settings'])
    })

    it('preserves consumer attributes and option semantics across filtering', async () => {
        const query = ref('')
        mounted = mount(defineComponent({
            setup: () => () => h(Command, { modelValue: 'selected' }, () => [
                h(CommandInput, { modelValue: query.value, 'onUpdate:modelValue': value => { query.value = value } }),
                h(CommandList, {}, () => [
                    h(CommandItem, { value: 'hidden', id: 'explicit-hidden', hidden: true }, () => 'Hidden option'),
                    h(CommandItem, { value: 'inert', id: 'explicit-inert', inert: true }, () => 'Inert option'),
                    h(CommandItem, {
                        value: 'selected', id: 'selected-option', role: 'presentation', tabindex: 77, 'aria-selected': false,
                    }, () => 'Selected option'),
                    h(CommandItem, { value: 'first', id: 'probe-first', 'aria-label': 'Custom name', 'data-custom': 'keep' }, () => 'Probe first'),
                    h(CommandItem, { value: 'trap', id: 'filter-trap', 'data-disabled': 'external' }, () => 'Filter trap'),
                    h(CommandItem, { value: 'last', id: 'probe-last' }, () => 'Probe last'),
                    h(CommandEmpty),
                ]),
            ]),
        }))

        const option = mounted.element.querySelector('#selected-option')!
        const input = mounted.element.querySelector<HTMLInputElement>('[role="searchbox"]')!
        expect(option.getAttribute('role')).toBe('option')
        expect(option.getAttribute('tabindex')).toBe('-1')
        expect(option.getAttribute('aria-selected')).toBe('true')
        expect(mounted.element.querySelector('#explicit-hidden')?.hasAttribute('hidden')).toBe(true)
        expect(mounted.element.querySelector('#explicit-inert')?.hasAttribute('inert')).toBe(true)
        await expect.element(page.getByRole('option', { name: 'Hidden option' })).not.toBeInTheDocument()
        await expect.element(page.getByRole('option', { name: 'Inert option' })).not.toBeInTheDocument()
        await expect.element(page.getByRole('option', { name: 'Custom name' })).toBeVisible()
        expect(mounted.element.querySelector('#probe-first')?.getAttribute('data-custom')).toBe('keep')

        query.value = 'Probe'
        await expect.poll(() => mounted!.element.querySelector('#filter-trap')?.getAttribute('data-disabled')).toBe('')
        input.focus()
        await userEvent.keyboard('{Home}{ArrowDown}')
        expect(input.getAttribute('aria-activedescendant')).toBe('probe-last')

        query.value = 'no-match'
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBeNull()
        await userEvent.keyboard('{ArrowDown}{Enter}')
        await expect.element(page.getByRole('option')).not.toBeInTheDocument()
        expect(input.hasAttribute('aria-activedescendant')).toBe(false)
    })
})
