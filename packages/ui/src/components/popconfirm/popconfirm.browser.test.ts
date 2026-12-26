import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { mount } from '@/test/browser-mount'
import { Button } from '@/components/button'
import Popconfirm from './Popconfirm.vue'
import '../../../dist/styles.css'

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

function isVisible(panel: Element, item: Element) {
    const top = panel.getBoundingClientRect().top + panel.clientTop
    const bounds = item.getBoundingClientRect()
    return bounds.top >= top && bounds.bottom <= top + panel.clientHeight
}

describe('Popconfirm 确认框交互', () => {
    it('只有危险操作时先聚焦确认框，移入按钮后才提交', async () => {
        const confirm = vi.fn()
        const wrapper = mount(defineComponent({
            setup: () => () => h(Popconfirm, {
                title: '移除草稿？',
                confirmButtonType: 'destructive',
                confirmButtonText: '移除',
                cancelable: false,
                onConfirm: confirm,
            }, () => h(Button, {}, () => '选择草稿')),
        }))
        try {
            const trigger = page.getByRole('button', { name: '选择草稿' })
            const button = trigger.element() as HTMLButtonElement
            button.focus()
            await userEvent.keyboard('{Enter}')
            const panel = page.getByRole('alertdialog', { name: '移除草稿？' })
            await expect.element(panel).toHaveFocus()
            await userEvent.keyboard('{Enter}')
            expect(confirm).not.toHaveBeenCalled()
            await userEvent.keyboard('{Tab}')
            await expect.element(panel.getByRole('button', { name: '移除' })).toHaveFocus()
            await userEvent.keyboard('{Enter}')
            expect(confirm).toHaveBeenCalledOnce()
            await expect.element(trigger).toHaveFocus()
        } finally {
            wrapper.unmount()
        }
    })

    it('从面板反向进入末项，循环时保留说明中的链接并跳过禁用项', async () => {
        const wrapper = mount(defineComponent({
            setup: () => () => h(Popconfirm, {
                title: '确认移除？', confirmButtonText: '移除', confirmButtonType: 'destructive', cancelable: false,
                class: 'max-h-32',
            }, {
                default: () => h(Button, {}, () => '编辑草稿'),
                description: () => [
                    h('a', { href: '#help' }, '查看恢复方法'),
                    h('p', { style: { minHeight: '12rem' } }, '文件将移到废纸篓。'),
                    h(Button, { disabled: true }, () => '正在同步'),
                ],
            }),
        }))
        try {
            const trigger = page.getByRole('button', { name: '编辑草稿' })
            const opener = trigger.element() as HTMLButtonElement
            opener.focus()
            await userEvent.keyboard('{Enter}')
            const panel = page.getByRole('alertdialog', { name: '确认移除？' })
            const action = panel.getByRole('button', { name: '移除' })
            const link = panel.getByRole('link', { name: '查看恢复方法' })
            await expect.element(panel).toHaveFocus()
            await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
            await expect.element(action).toHaveFocus()
            await expect.poll(() => isVisible(panel.element(), action.element())).toBe(true)
            await userEvent.keyboard('{Tab}')
            await expect.element(link).toHaveFocus()
            await expect.poll(() => isVisible(panel.element(), link.element())).toBe(true)
            await userEvent.keyboard('{Tab}')
            await expect.element(action).toHaveFocus()
            await userEvent.keyboard('{Escape}')
            await expect.element(trigger).toHaveFocus()
        } finally {
            wrapper.unmount()
        }
    })

    it('窄屏大字下完整展示草稿说明和两项操作', async () => {
        const phone = { width: 320, height: 600, fontSize: '24px' }
        const initial = { width: innerWidth, height: innerHeight, fontSize: document.documentElement.style.fontSize }
        await page.viewport(phone.width, phone.height)
        document.documentElement.style.fontSize = phone.fontSize
        const wrapper = mount(defineComponent({
            setup: () => () => h(Popconfirm, {
                title: '确认把所选的全部草稿从这个工作区移到废纸篓吗？',
                confirmButtonType: 'destructive',
                cancelButtonText: '返回并继续编辑此草稿',
                confirmButtonText: '确认将所选草稿移到废纸篓',
            }, {
                default: () => h(Button, {}, () => '移除草稿'),
                description: () => '工作区里的其他人将无法继续编辑这些草稿。你可以从废纸篓中将它们还原。',
            }),
        }))
        try {
            await userEvent.click(page.getByRole('button', { name: '移除草稿' }))
            const panel = page.getByRole('alertdialog')
            await expect.element(panel.getByRole('button', { name: '返回并继续编辑此草稿' })).toHaveFocus()
            await expect.poll(() => {
                const box = panel.element()
                const bounds = box.getBoundingClientRect()
                return Math.max(box.scrollHeight - box.clientHeight, box.scrollWidth - box.clientWidth,
                    -bounds.left, bounds.right - innerWidth, bounds.bottom - innerHeight)
            }).toBeLessThanOrEqual(0)
        } finally {
            wrapper.unmount()
            document.documentElement.style.fontSize = initial.fontSize
            await page.viewport(initial.width, initial.height)
        }
    })

    it('长说明从顶部开始阅读，切换到操作时才滚动', async () => {
        const wrapper = mount(defineComponent({
            setup: () => () => h(Popconfirm, {
                title: '移除全部草稿？', class: 'max-h-32', cancelButtonText: '保留',
            }, {
                default: () => h(Button, {}, () => '移除全部'),
                description: () => h('p', { style: { minHeight: '12rem' } }, '草稿可在废纸篓中还原。'),
            }),
        }))
        try {
            await userEvent.click(page.getByRole('button', { name: '移除全部' }))
            const panel = page.getByRole('alertdialog', { name: '移除全部草稿？' })
            await expect.element(panel).toHaveFocus()
            const scroller = panel.element()
            expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
            expect(scroller.scrollTop).toBe(0)
            await userEvent.keyboard('{Tab}')
            const cancel = panel.getByRole('button', { name: '保留' })
            await expect.element(cancel).toHaveFocus()
            await expect.poll(() => isVisible(scroller, cancel.element())).toBe(true)
            await userEvent.keyboard('{Escape}')
        } finally {
            wrapper.unmount()
        }
    })
})
