import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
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

describe('TagsInput 选中标签与删除事件', () => {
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
        const { buttons, tags, onRemoveTag } = mountTags(['宁波', '上海', '宁波'])
        await userEvent.click(buttons.last())
        expect(tags.value).toEqual(['宁波', '上海'])
        expect(onRemoveTag.mock.calls).toEqual([['宁波']])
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
