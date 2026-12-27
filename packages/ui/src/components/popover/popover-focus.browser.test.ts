import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, type VNode } from 'vue'
import { mount } from '@/test/browser-mount'
import { Button } from '@/components/button'
import { Popover, PopoverContent, PopoverTrigger } from '.'
import '../../../dist/styles.css'

const trigger = page.getByRole('button', { name: '显示设置' })
const panel = page.getByRole('dialog', { name: '显示设置' })
const description = () => h('p', { style: { minHeight: '12rem' } }, '可将当前设置应用到整个工作区。')
let wrapper: ReturnType<typeof mount> | undefined

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

async function openPanel(
    render: () => VNode[],
    contentProps: Record<string, unknown> = {},
    modal = false,
) {
    wrapper = mount({
        render: () => h(Popover, { modal }, () => [
            h(PopoverTrigger, { asChild: true }, () => h(Button, {}, () => '显示设置')),
            h(PopoverContent, { class: 'max-h-32', ...contentProps }, render),
        ]),
    })
    const opener = trigger.element() as HTMLElement
    opener.focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(panel).toBeVisible()
}

async function expectVisibleFocus(name: string) {
    const control = panel.getByRole('button', { name })
    await expect.element(control).toHaveFocus()
    await expect.poll(() => {
        const surface = panel.element()
        const top = surface.getBoundingClientRect().top + surface.clientTop
        const bounds = control.element().getBoundingClientRect()
        return bounds.top >= top && bounds.bottom <= top + surface.clientHeight
    }).toBe(true)
}

describe('Popover 浮层内的键盘焦点', () => {
    it.each([false, true])('纯文字面板接收翻页，退出时返回触发器，modal=%s', async modal => {
        await openPanel(() => [description()], {}, modal)
        await expect.element(panel).toHaveFocus()
        await userEvent.keyboard('{PageDown}')
        await expect.poll(() => panel.element().scrollTop).toBeGreaterThan(0)
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    })

    it('自定义根节点仅包含禁用操作时聚焦面板', async () => {
        await openPanel(() => [h('section', {}, [h(Button, { disabled: true }, () => '保存')])], { asChild: true })
        await expect.element(panel).toHaveFocus()
    })

    it('先展示长说明，再将焦点滚动到操作按钮', async () => {
        await openPanel(() => [description(), h(Button, {}, () => '应用')])
        await expect.element(panel).toHaveFocus()
        expect(panel.element().scrollTop).toBe(0)
        await userEvent.keyboard('{Tab}')
        await expectVisibleFocus('应用')
    })

    it('向前和向后循环时完整展示首尾操作', async () => {
        await openPanel(() => [h(Button, {}, () => '编辑'), description(), h(Button, {}, () => '保存')])
        await expectVisibleFocus('编辑')
        await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
        await expectVisibleFocus('保存')
        await userEvent.keyboard('{Tab}')
        await expectVisibleFocus('编辑')
    })

    it('保留自定义面板标识并在焦点滚动时向调用方转发一次事件', async () => {
        const id = 'display-settings'
        const onFocusin = vi.fn()
        await openPanel(() => [h(Button, {}, () => '编辑'), description(), h(Button, {}, () => '保存')], { id, onFocusin })
        await expectVisibleFocus('编辑')
        await expect.element(panel).toHaveAttribute('id', id)
        await expect.element(trigger).toHaveAttribute('aria-controls', id)
        onFocusin.mockClear()
        await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
        await expectVisibleFocus('保存')
        expect(onFocusin).toHaveBeenCalledOnce()
    })

    it('调用方取消自动聚焦时保留触发器焦点', async () => {
        const onOpenAutoFocus = vi.fn((event: Event) => event.preventDefault())
        await openPanel(() => [description()], { onOpenAutoFocus })
        await new Promise(requestAnimationFrame)
        expect(onOpenAutoFocus).toHaveBeenCalledOnce()
        await expect.element(trigger).toHaveFocus()
    })
})
