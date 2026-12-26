import { computeAccessibleDescription } from 'dom-accessibility-api'
import { TooltipRoot, TooltipTrigger } from 'reka-ui'
import { afterEach, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import TooltipContent from './TooltipContent.vue'
import TooltipProvider from './TooltipProvider.vue'
import '../../../dist/styles.css'

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function mountStatus() {
    const message = ref('正在保存')
    const label = ref<string>()
    const decoration = ref(false)
    const Status = defineComponent(() => () => h('strong', message.value))
    mounted = mount({
        render: () => h(TooltipProvider, {}, () => h(TooltipRoot, {}, () => [
            h(TooltipTrigger, {}, () => '保存'),
            h(TooltipContent, label.value ? { ariaLabel: label.value } : {}, () => [
                decoration.value && h('span', { 'aria-hidden': 'true' }, '✓'),
                h(Status),
            ]),
        ])),
    })
    const button = page.getByRole('button', { name: '保存' })
    button.element().focus()
    const description = () => computeAccessibleDescription(button.element())
    return { button, description, message, label, decoration }
}

it('更新提示中的子组件时同步焦点描述，关闭后解除关联', async () => {
    const { button, description, message, decoration } = mountStatus()
    await expect.poll(description).toBe('正在保存')
    const id = button.element().getAttribute('aria-describedby')
    decoration.value = true
    message.value = '保存成功'
    await expect.poll(description).toBe('保存成功')
    message.value = ''
    await expect.poll(description).toBe('')
    message.value = '已同步'
    await expect.poll(description).toBe('已同步')
    expect(button.element().getAttribute('aria-describedby')).toBe(id)
    await userEvent.keyboard('{Escape}')
    await expect.poll(description).toBe('')
    await expect.element(button).toHaveFocus()
    expect(button.element().hasAttribute('aria-describedby')).toBe(false)
})

it('打开期间设置专用说明，移除后恢复当前提示文字', async () => {
    const { description, message, label } = mountStatus()
    await expect.poll(description).toBe('正在保存')
    label.value = '正在将草稿保存到云端'
    await expect.poll(description).toBe(label.value)
    message.value = '已同步'
    label.value = '已将草稿保存到云端'
    await expect.poll(description).toBe(label.value)
    label.value = undefined
    await expect.poll(description).toBe('已同步')
})
