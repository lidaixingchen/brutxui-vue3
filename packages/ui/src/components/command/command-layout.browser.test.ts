import { afterEach, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { ConfigProvider } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import Combobox from '../combobox/Combobox.vue'
import Command from './Command.vue'
import CommandDialog from './CommandDialog.vue'
import CommandInput from './CommandInput.vue'
import CommandList from './CommandList.vue'
import CommandItem from './CommandItem.vue'
import CommandGroup from './CommandGroup.vue'
import CommandSeparator from './CommandSeparator.vue'
import CommandShortcut from './CommandShortcut.vue'
import CommandEmpty from './CommandEmpty.vue'
import '../../../dist/styles.css'

const initialFontSize = document.documentElement.style.fontSize
const narrowWidth = '144px'
const largeFontSize = '24px'
let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    document.documentElement.style.fontSize = initialFontSize
})

function renderOptions() {
    return [
        h(CommandInput),
        h(CommandEmpty, null, () => 'NoMatchingCommandsInThisWorkspace'),
        h(CommandList, null, () => h(CommandGroup, { title: 'ProjectCommandsWorldwide' }, () => [
            h(CommandItem, { value: 'open' }, () => [
                h('span', '打开报告'),
                h(CommandShortcut, null, () => 'Ctrl+Shift+ArrowDown'),
            ]),
        ])),
    ]
}

function expectFits(element: Element) {
    expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth)
}

it.each(['inline', 'dialog'])('命令面板 %s 跟随局部方向，搜索框与选项同步变化', async (component) => {
    const dir = ref('rtl')
    wrapper = mount(defineComponent(() => () => h('div', { dir: dir.value }, [
        component === 'dialog' ? h(CommandDialog, { open: true }, renderOptions) : h(Command, null, renderOptions),
    ])))
    await expect.poll(() => document.querySelector('[role="option"]')).not.toBeNull()
    const input = document.querySelector('[role="searchbox"]')!
    const option = document.querySelector('[role="option"]')!
    for (const value of ['rtl', 'ltr']) {
        dir.value = value
        await expect.poll(() => getComputedStyle(input).direction).toBe(value)
        expect(getComputedStyle(option).direction).toBe(value)
    }
})

it('组件显式方向优先于配置提供者，解除配置后恢复继承', async () => {
    const dir = ref<'ltr' | 'rtl'>()
    wrapper = mount(defineComponent(() => () => h(ConfigProvider, { dir: 'rtl' }, () =>
        h(Command, { dir: dir.value }, renderOptions)
    )))
    const option = document.querySelector('[role="option"]')!
    expect(getComputedStyle(option).direction).toBe('rtl')
    dir.value = 'ltr'
    await expect.poll(() => getComputedStyle(option).direction).toBe('ltr')
    dir.value = undefined
    await expect.poll(() => getComputedStyle(option).direction).toBe('rtl')
})

it('放大后长标题、快捷键和空结果均在窄栏内完整换行', async () => {
    document.documentElement.style.fontSize = largeFontSize
    wrapper = mount(defineComponent(() => () => h('div', { style: { width: narrowWidth } }, [
        h(Command, null, renderOptions),
    ])))
    for (const slot of ['group-heading', 'group', 'item', 'shortcut', 'input']) {
        expectFits(document.querySelector(`[data-slot="command-${slot}"]`)!)
    }
    const input = document.querySelector<HTMLInputElement>('[role="searchbox"]')!
    await userEvent.type(input, 'missing')
    expectFits(document.querySelector('[data-slot="command-empty"]')!)
})

it('组合框在窄栏中保留文字空间，复选框跟随书写方向', async () => {
    document.documentElement.style.fontSize = largeFontSize
    wrapper = mount(defineComponent(() => () => h('div', { dir: 'rtl', style: { width: narrowWidth } }, [
        h(Combobox, { multiple: true, options: [{ value: 'vue', label: 'Vue' }], modelValue: ['vue'] }),
    ])))
    const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
    expect(getComputedStyle(trigger.querySelector('span')!).textAlign).toBe('start')
    await userEvent.click(trigger)
    const row = document.querySelector<HTMLElement>('[role="option"]')!
    await expect.poll(() => getComputedStyle(row).direction).toBe('rtl')
    const checkbox = row.firstElementChild as HTMLElement
    const label = row.lastElementChild!
    expect(checkbox.getBoundingClientRect().left).toBeGreaterThan(label.getBoundingClientRect().right)
    expect(checkbox.offsetWidth).toBeGreaterThan(0)
    expect(checkbox.offsetWidth).toBe(checkbox.offsetHeight)
    expect(label.clientHeight).toBeLessThanOrEqual(Math.ceil(parseFloat(getComputedStyle(label).lineHeight)))
    expectFits(row)
})

it('筛选时分隔线只出现在相邻的可见分组之间', async () => {
    const commands = ['新建文件', '粘贴', '打开文件', '回到首页']
    wrapper = mount(defineComponent(() => () => h(Command, null, () => [
        h(CommandInput),
        h(CommandEmpty),
        h(CommandList, null, () => commands.flatMap((label, index) => [
            index ? h(CommandSeparator) : null,
            h(CommandGroup, { title: label }, () => h(CommandItem, { value: label }, () => label)),
        ])),
    ])))
    const input = document.querySelector<HTMLInputElement>('[role="searchbox"]')!
    const list = document.querySelector<HTMLElement>('[data-slot="command-list"]')!
    const dividers = () => Array.from(list.children)
        .filter(node => node.getBoundingClientRect().height > 0)
        .map(node => node.tagName === 'HR' ? '|' : node.querySelector('[role="option"]')?.textContent)
        .join('')
    await expect.poll(dividers).toBe(commands.join('|'))
    for (const [query, expected] of [
        ['新建', '新建文件'], ['粘贴', '粘贴'], ['首页', '回到首页'], ['文件', '新建文件|打开文件'], ['归档', ''],
    ] as const) {
        await userEvent.clear(input)
        await userEvent.type(input, query)
        await expect.poll(dividers).toBe(expected)
    }
    await userEvent.clear(input)
    await expect.poll(dividers).toBe(commands.join('|'))
})

it('替换列表元素时同步搜索框关联和滚动导航', async () => {
    const tag = ref<'div' | 'section'>('div')
    const commands = Array.from({ length: 12 }, (_, index) => `文件 ${index}`)
    wrapper = mount(defineComponent(() => () => h(Command, null, () => [
        h(CommandInput),
        h(CommandList, { as: tag.value, id: `files-${tag.value}`, class: 'max-h-32' }, () =>
            commands.map(value => h(CommandItem, { value, key: value }, () => value))
        ),
    ])))
    const input = document.querySelector<HTMLInputElement>('[role="searchbox"]')!
    await expect.poll(() => input.getAttribute('aria-controls')).toBe('files-div')
    tag.value = 'section'
    await expect.poll(() => input.getAttribute('aria-controls')).toBe('files-section')
    const list = document.getElementById('files-section')!
    expect(list.tagName).toBe('SECTION')
    input.focus()
    await userEvent.keyboard('{Home}')
    await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(list.querySelector('[role="option"]')!.id)
    list.scrollTop = list.scrollHeight
    await expect.poll(() => input.hasAttribute('aria-activedescendant')).toBe(false)
    await userEvent.keyboard('{ArrowUp}')
    const options = list.querySelectorAll('[role="option"]')
    expect(input.getAttribute('aria-activedescendant')).toBe(options[options.length - 1]!.id)
})
