import { expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import DropdownMenuContent from './DropdownMenuContent.vue'
import DropdownMenuItem from './DropdownMenuItem.vue'
import '../../../dist/styles.css'

it('菜单项的关闭策略和调用方的选择事件共同决定鼠标、键盘激活后的开合', async () => {
    const selected: string[] = []
    const wrapper = mount({
        render: () => h(DropdownMenuRoot, () => [
            h(DropdownMenuTrigger, () => '操作'),
            h(DropdownMenuContent, () => [
                h(DropdownMenuItem, {
                    closeOnSelect: false,
                    onSelect: () => selected.push('保留'),
                }, () => '保留'),
                h(DropdownMenuItem, {
                    closeOnSelect: true,
                    onSelect: (event: Event) => {
                        selected.push('暂存')
                        event.preventDefault()
                    },
                }, () => '暂存'),
                h(DropdownMenuItem, {
                    dataTone: 'danger',
                    onSelect: () => selected.push('移除'),
                }, () => '移除'),
            ]),
        ]),
    })
    onTestFinished(() => wrapper.unmount())
    const trigger = page.getByRole('button', { name: '操作' })
    const triggerElement = trigger.element()
    await userEvent.click(trigger)
    const item = page.getByRole('menuitem', { name: '保留' })
    await userEvent.click(item)
    expect(selected).toEqual(['保留'])
    expect(triggerElement.getAttribute('aria-expanded')).toBe('true')
    expect(item.element().hasAttribute('close-on-select')).toBe(false)
    await userEvent.keyboard('{Enter}')
    expect(selected).toEqual(['保留', '保留'])
    await userEvent.click(page.getByRole('menuitem', { name: '暂存' }))
    const remove = page.getByRole('menuitem', { name: '移除' })
    await expect.element(remove).toHaveAttribute('data-tone', 'danger')
    await userEvent.click(remove)
    expect(selected).toEqual(['保留', '保留', '暂存', '移除'])
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
})
