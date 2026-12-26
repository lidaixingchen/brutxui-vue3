import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { mount } from '@/test/browser-mount'
import TagsInput from './TagsInput.vue'
import TagsInputInput from './TagsInputInput.vue'
import TagsInputItem from './TagsInputItem.vue'
import TagsInputItemDelete from './TagsInputItemDelete.vue'
import TagsInputItemText from './TagsInputItemText.vue'
import '../../../dist/styles.css'

const MINIMUM_TARGET_PX = 24
const LONG_LABEL = 'NEO-BRUTALISM-VISUAL-LIBRARY'
const NARROW_WIDTH = '10rem'
let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function mountTag(dir: 'ltr' | 'rtl', width: string) {
    const onRemoveTag = vi.fn()
    mounted = mount(defineComponent(() => () => h('div', { dir, style: { width, margin: '2rem' } }, [
        h(TagsInput, { dir, modelValue: [LONG_LABEL], onRemoveTag }, () => [
            h(TagsInputItem, { value: LONG_LABEL }, () => [
                h(TagsInputItemText, {}, () => LONG_LABEL),
                h(TagsInputItemDelete),
            ]),
            h(TagsInputInput, { placeholder: '添加标签' }),
        ]),
    ])))
    return { onRemoveTag, action: page.getByRole('button') }
}

describe.each(['ltr', 'rtl'] as const)('标签布局与操作（%s）', dir => {
    it('窄栏中的长标签与文本输入区完整可见', async () => {
        const { action } = mountTag(dir, NARROW_WIDTH)
        const input = page.getByRole('textbox').element()
        const root = input.parentElement!
        await expect.element(action).toBeVisible()
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
        const rect = action.element().getBoundingClientRect()
        expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX)
        expect(input.getBoundingClientRect().width).toBeGreaterThan(0)
    })

    it('长标签的删除按钮在悬停和按住时保持原位可点', async () => {
        const { action, onRemoveTag } = mountTag(dir, '24rem')
        await expect.element(action).toBeVisible()
        const button = action.element()
        const tag = button.parentElement!
        const rect = button.getBoundingClientRect()
        const center = () => document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
        const settle = () => Promise.allSettled(tag.getAnimations({ subtree: true }).map(animation => animation.finished))
        await userEvent.hover(button)
        await settle()
        expect(button.contains(center())).toBe(true)
        await commands.pressPrimaryPointer()
        try {
            await settle()
            expect(button.contains(center())).toBe(true)
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(onRemoveTag.mock.calls).toEqual([[LONG_LABEL]])
    })
})
