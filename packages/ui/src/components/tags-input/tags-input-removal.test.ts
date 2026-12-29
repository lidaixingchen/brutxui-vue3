import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { dispatchKeydown } from '@/test/keyboard'
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from './index'

const fixed = '固定'
const repeated = '设计'
const editable = '研发'

async function mountTags(initial: string[], { asChild = false, reversed = false } = {}) {
    const tags = ref(initial)
    const removed = vi.fn()
    const renderTags = () => [
        ...(reversed ? [...tags.value].reverse() : tags.value).map((value, index) =>
            h(TagsInputItem, { key: index, value, disabled: value === fixed }, () => [
                h(TagsInputItemText, null, () => value),
                h(TagsInputItemDelete),
            ]),
        ),
        h(TagsInputInput),
    ]
    const wrapper = mount(defineComponent(() => () => h(TagsInput, {
        asChild,
        duplicate: true,
        modelValue: tags.value,
        'onUpdate:modelValue': value => { tags.value = value as string[] },
        onRemoveTag: removed,
    }, () => asChild ? h('section', renderTags()) : renderTags())), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    await nextTick()
    const input = wrapper.get<HTMLInputElement>('input[data-tags-input-control]').element
    const buttons = () => wrapper.findAll<HTMLButtonElement>('button').map(button => button.element)
    const press = (key: string, init?: KeyboardEventInit) => {
        dispatchKeydown(input, key, init)
        return nextTick()
    }
    return { input, buttons, tags, removed, press }
}

describe('TagsInput 标签移除', () => {
    it.each(['鼠标', '键盘'])('%s 移除被固定项隔开的同名标签，事件与模型一致', async source => {
        const { tags, input, buttons, removed, press } = await mountTags([repeated, fixed, editable, repeated])
        if (source === '鼠标') {
            const last = buttons().at(-1)!
            last.focus()
            last.click()
            await flushPromises()
        } else {
            input.focus()
            await press('Backspace')
            expect(removed).not.toHaveBeenCalled()
            await press('Delete')
            expect(document.activeElement).toBe(input)
        }
        expect(tags.value).toEqual([repeated, fixed, editable])
        expect(removed.mock.calls).toEqual([[repeated]])
    })

    it('连续删除按展示顺序跳过固定项，移除到最后一个可用标签后保留输入焦点', async () => {
        const { input, tags, removed, press } = await mountTags([repeated, fixed, editable], { asChild: true, reversed: true })
        input.focus()
        await press('ArrowLeft')
        await press('Backspace')
        expect(tags.value).toEqual([fixed, editable])
        await press('Delete')
        expect(tags.value).toEqual([fixed])
        expect(removed.mock.calls).toEqual([[repeated], [editable]])
        expect(document.activeElement).toBe(input)
    })

    it('组合输入和已被消费的删除键保留选中项，普通删除键移除它', async () => {
        const { tags, input, removed, press } = await mountTags([fixed, editable])
        input.focus()
        await press('Backspace')
        await press('Delete', { isComposing: true })
        input.addEventListener('keydown', event => event.preventDefault(), { capture: true, once: true })
        await press('Backspace')
        expect(removed).not.toHaveBeenCalled()
        expect(tags.value).toEqual([fixed, editable])
        await press('Delete')
        expect(tags.value).toEqual([fixed])
        expect(removed.mock.calls).toEqual([[editable]])
    })

    it('选中的标签被外部移除后，删除键保留其余标签', async () => {
        const { tags, input, removed, press } = await mountTags([editable, repeated])
        input.focus()
        await press('Backspace')
        tags.value = [editable]
        await nextTick()
        await press('Delete')
        expect(tags.value).toEqual([editable])
        expect(removed).not.toHaveBeenCalled()
    })

    it('点击删除后保留业务回调主动转移的焦点', async () => {
        const { input, buttons, removed, tags } = await mountTags([fixed, editable, repeated])
        const [, keep, discard] = buttons()
        removed.mockImplementation(() => keep.focus())
        input.focus()
        discard.click()
        await flushPromises()
        expect(tags.value).toEqual([fixed, editable])
        expect(document.activeElement).toBe(keep)
    })
})
