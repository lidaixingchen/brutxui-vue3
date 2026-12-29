import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import TagsInput from './TagsInput.vue'
import TagsInputInput from './TagsInputInput.vue'
import TagsInputItem from './TagsInputItem.vue'
import TagsInputItemDelete from './TagsInputItemDelete.vue'
import TagsInputItemText from './TagsInputItemText.vue'
import '../../../dist/styles.css'

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function mountTags(initial: string[], { reverse = false, locked = '' } = {}) {
    const tags = ref(initial)
    const onRemoveTag = vi.fn()
    mounted = mount(defineComponent(() => () => h(TagsInput, {
        modelValue: tags.value,
        'onUpdate:modelValue': value => { tags.value = value as string[] },
        duplicate: true,
        onRemoveTag,
    }, () => [
        ...(reverse ? [...tags.value].reverse() : tags.value).map((value, index) =>
            h(TagsInputItem, { key: index, value, disabled: value === locked }, () => [
                h(TagsInputItemText, {}, () => value),
                h(TagsInputItemDelete),
            ])),
        h(TagsInputInput, { 'aria-label': '添加标签' }),
    ])))
    return { input: page.getByRole('textbox'), buttons: page.getByRole('button'), tags, onRemoveTag }
}

describe('TagsInput 输入区域', () => {
    it.each([true, false])('点外框的留白继续编辑，保留插槽操作的焦点（自定义外框 %s）', async asChild => {
        const disabled = ref(false)
        const nodes = () => [
            h(TagsInputInput),
            h(Button, { type: 'button' }, () => '选择分类'),
        ]
        mounted = mount(defineComponent(() => () => h(TagsInput, {
            asChild, disabled: disabled.value, ariaLabel: '分类',
        }, () => asChild ? h('section', nodes()) : nodes())))
        const group = page.getByRole('group', { name: '分类' })
        const input = page.getByRole('textbox')
        const choose = page.getByRole('button', { name: '选择分类' })
        const frame = group.element() as HTMLElement
        const box = frame.getBoundingClientRect()
        const field = input.element().getBoundingClientRect()
        const point = { x: field.left - box.left + field.width / 2, y: frame.clientTop + 1 }
        await userEvent.click(group, { position: point })
        await expect.element(input).toHaveFocus()
        await userEvent.keyboard('A')
        await expect.element(input).toHaveValue('A')
        await userEvent.click(choose)
        await expect.element(choose).toHaveFocus()
        disabled.value = true
        await expect.element(input).toBeDisabled()
        frame.click()
        expect(document.activeElement).toBe(choose.element())
    })
})

describe('TagsInput 选中标签与删除事件', () => {
    it('朗读删除动作、标签文字与禁用状态，移除后继续编辑', async () => {
        const { input } = mountTags(['杭州', '上海'], { locked: '杭州' })
        const locked = page.getByRole('button', { name: '删除标签 杭州' })
        const remove = page.getByRole('button', { name: '删除标签 上海' })
        expect(page.getByRole('group', { name: '标签输入' }).elements()).toHaveLength(1)
        expect(locked.elements()).toHaveLength(1)
        await expect.element(locked).toBeDisabled()
        await userEvent.click(remove)
        await expect.element(input).toHaveFocus()
        await userEvent.keyboard('new')
        await expect.element(input).toHaveValue('new')
    })

    it('使用可见文字命名操作，保留自定义名称与事件中的主动移焦', async () => {
        const tags = ref(['a', 'b'])
        const save = page.getByRole('button', { name: '保存' })
        mounted = mount(defineComponent(() => () => h('div', [
            h(TagsInput, {
                ariaLabel: '文章标签',
                modelValue: tags.value,
                'onUpdate:modelValue': value => { tags.value = value as string[] },
                onRemoveTag: () => save.element().focus(),
            }, () => [
                ...tags.value.map(value => h(TagsInputItem, { key: value, value }, () => [
                    h(TagsInputItemText, {}, () => value === 'a' ? '设计' : '技术'),
                    h(TagsInputItemDelete, { id: value, ariaLabel: value === 'b' ? '移除技术分类' : undefined }),
                ])),
                h(TagsInputInput),
            ]),
            h('button', { type: 'button' }, '保存'),
        ])))
        expect(page.getByRole('textbox', { name: '文章标签' }).elements()).toHaveLength(1)
        expect(page.getByRole('button', { name: '删除标签 设计' }).elements()).toHaveLength(1)
        await userEvent.click(page.getByRole('button', { name: '移除技术分类' }))
        await expect.element(save).toHaveFocus()
    })

    it('连续退格跳过禁用标签并保留输入焦点', async () => {
        const { input, tags, onRemoveTag } = mountTags(['杭州', '上海', '宁波'], { locked: '上海' })
        await userEvent.click(input)
        await userEvent.keyboard('{Backspace}{Backspace}')
        expect(tags.value).toEqual(['杭州', '上海'])
        expect(onRemoveTag.mock.calls).toEqual([['宁波']])
        await userEvent.keyboard('{Delete}')
        expect(tags.value).toEqual(['上海'])
        expect(onRemoveTag.mock.calls).toEqual([['宁波'], ['杭州']])
        await expect.element(input).toHaveFocus()
    })

    it('点击禁用项之后的标签，按实际删除的值发送一次事件', async () => {
        const { buttons, tags, onRemoveTag } = mountTags(['杭州', '上海', '宁波'], { locked: '杭州' })
        await userEvent.click(buttons.last())
        expect(tags.value).toEqual(['杭州', '上海'])
        expect(onRemoveTag.mock.calls).toEqual([['宁波']])
    })

    it('同名标签只移除点击的那一项', async () => {
        const { buttons, input, tags, onRemoveTag } = mountTags(['宁波', '上海', '宁波'])
        await userEvent.click(buttons.last())
        expect(tags.value).toEqual(['宁波', '上海'])
        expect(onRemoveTag.mock.calls).toEqual([['宁波']])
        await expect.element(input).toHaveFocus()
    })

    it('按展示顺序导航，按选中值移除倒序标签', async () => {
        const { input, tags, onRemoveTag } = mountTags(['杭州', '上海', '宁波'], { reverse: true })
        await userEvent.click(input)
        await userEvent.keyboard('{ArrowLeft}{Delete}')
        expect(tags.value).toEqual(['上海', '宁波'])
        expect(onRemoveTag.mock.calls).toEqual([['杭州']])
    })

    it('输入法组合期间保留标签并将后续删除交给当前选项', async () => {
        const { input, tags, onRemoveTag } = mountTags(['杭州', '上海'])
        await userEvent.click(input)
        await userEvent.keyboard('{Backspace}')
        input.element().dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Backspace', isComposing: true, bubbles: true, cancelable: true,
        }))
        expect(onRemoveTag).not.toHaveBeenCalled()
        await userEvent.keyboard('{Backspace}')
        expect(tags.value).toEqual(['杭州'])
        expect(onRemoveTag.mock.calls).toEqual([['上海']])
    })

    it('选中项被外部移除时，删除键保留其余标签', async () => {
        const { input, tags, onRemoveTag } = mountTags(['杭州', '上海'])
        await userEvent.click(input)
        await userEvent.keyboard('{Backspace}')
        tags.value = ['杭州']
        await expect.element(page.getByText('上海')).not.toBeInTheDocument()
        await userEvent.keyboard('{Delete}')
        expect(tags.value).toEqual(['杭州'])
        expect(onRemoveTag).not.toHaveBeenCalled()
    })

    it('同名对象按模型中的值移除，支持自定义根元素', async () => {
        const locked = { id: 'preset', label: '杭州' }
        const current = { id: 'custom', label: '杭州' }
        const tags = ref([locked, current])
        const onRemoveTag = vi.fn()
        mounted = mount(defineComponent(() => () => h(TagsInput, {
            asChild: true,
            modelValue: tags.value,
            'onUpdate:modelValue': value => { tags.value = value as typeof tags.value },
            onRemoveTag,
        }, () => h('section', [
            ...tags.value.map(tag => h(TagsInputItem, {
                key: tag.id, value: tag, disabled: tag.id === locked.id,
            }, () => [
                h(TagsInputItemText, {}, () => tag.label),
                h(TagsInputItemDelete),
            ])),
            h(TagsInputInput),
        ]))))
        const input = page.getByRole('textbox')
        expect(input.element().closest('section')?.getAttribute('aria-label')).toBe('标签输入')
        await userEvent.click(input)
        await userEvent.keyboard('{Backspace}{Backspace}')
        expect(tags.value).toEqual([locked])
        expect(onRemoveTag.mock.calls).toEqual([[current]])
    })
})
