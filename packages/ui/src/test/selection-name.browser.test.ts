import { expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref, type Component } from 'vue'
import { computeAccessibleName } from 'dom-accessibility-api'
import { mount } from './browser-mount'
import Cascader from '@/components/cascader/Cascader.vue'
import Combobox from '@/components/combobox/Combobox.vue'
import Label from '@/components/label/Label.vue'
import Select from '@/components/select/Select.vue'
import TreeSelect from '@/components/tree-select/TreeSelect.vue'
import '../../dist/styles.css'

const options = [{ value: 'draft', id: 'draft', label: '草稿' }]
const selectors: { name: string, component: Component, data: Record<string, unknown>, list: string }[] = [
    { name: 'Select', component: Select, data: { options }, list: 'listbox' },
    { name: 'Combobox', component: Combobox, data: { options }, list: 'listbox' },
    { name: 'TreeSelect', component: TreeSelect, data: { nodes: options }, list: 'tree' },
    { name: 'Cascader', component: Cascader, data: { options }, list: 'listbox' },
]

it.each(selectors)('$name 弹层与结果沿用当前控件的标签及优先级', async ({ name, component, data, list }) => {
    const caption = ref('文件')
    const target = ref('folder')
    const explicit = ref<string>()
    const titleId = ref<string>()
    const wrapper = mount(defineComponent(() => () => h('div', [
        h(Label, { for: 'folder', required: true }, () => caption.value),
        h(Label, { for: 'folder' }, () => '分类'),
        h(Label, { for: 'archive', id: 'archive-title' }, () => '存档'),
        h('span', { id: 'alternate' }, '项目'),
        h(component, {
            ...data, id: target.value, ariaLabel: explicit.value, ariaLabelledby: titleId.value,
            placeholder: '请选择内容',
        }),
    ])))
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const expectNames = async (text: string) => {
        const roles = name === 'Select' ? [list] : [list, 'dialog']
        await expect.poll(() => roles.map(role => {
            const element = document.querySelector(`[role="${role}"]`)
            return element && computeAccessibleName(element)
        })).toEqual(roles.map(() => text))
    }
    await expectNames('文件 分类')
    caption.value = '合同'
    await expectNames('合同 分类')
    target.value = 'archive'
    await expectNames('存档')
    explicit.value = '审批'
    await expectNames('审批')
    titleId.value = 'alternate'
    await expectNames('项目')
    titleId.value = undefined
    explicit.value = undefined
    target.value = 'free'
    await expectNames('请选择内容')
    await userEvent.keyboard('{Escape}')
})
