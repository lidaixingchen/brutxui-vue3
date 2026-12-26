import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import '../../../dist/styles.css'
import { destroyAllOverlays } from '@/lib/render-imperative'
import { mount } from '@/test/browser-mount'
import MessageBox from './MessageBox.vue'
import { showDialog } from '../dialog/functional'
import { showPrompt } from './functional'

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    destroyAllOverlays()
    mounted?.unmount()
    mounted = undefined
})

describe('MessageBox 关闭请求', () => {
    const closePosition = { x: 8, y: 8 }

    async function setup(prevent?: 'escape' | 'pointer' | 'interact') {
        const events: string[] = []
        const open = ref(true)
        mounted = mount(defineComponent(() => () => h(MessageBox, {
            open: open.value,
            title: '保存草稿？',
            message: '请确认设置。',
            onCancel: () => events.push('cancel'),
            onConfirm: () => events.push('confirm'),
            'onUpdate:open': (value: boolean) => {
                events.push(`open:${value}`)
                open.value = value
            },
            onEscapeKeyDown(event: Event) {
                if (prevent === 'escape') event.preventDefault()
            },
            onPointerDownOutside(event: Event) {
                if (prevent === 'pointer') event.preventDefault()
            },
            onInteractOutside(event: Event) {
                if (prevent === 'interact') event.preventDefault()
            },
        })))
        const panel = page.getByRole('dialog')
        await expect.element(panel).toBeVisible()
        const overlay = panel.element().previousElementSibling!
        return { events, panel, overlay }
    }

    it('遮罩保留触摸点击并在取消关闭时维持面板焦点', async () => {
        const { panel, overlay, events } = await setup('pointer')
        const target = overlay.querySelector<HTMLElement>('[aria-hidden="true"]')!
        const touch = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' })
        expect(target.dispatchEvent(touch)).toBe(true)
        expect(events).toEqual([])
        const mouse = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
        expect(target.dispatchEvent(mouse)).toBe(false)
        target.click()
        await expect.element(panel).toBeVisible()
        expect(panel.element().contains(document.activeElement)).toBe(true)
        expect(events).toEqual([])
    })

    it.each(['关闭按钮', '取消按钮', 'Escape', '遮罩', '确认按钮'])('%s 仅通知一次决策及状态更新', async action => {
        const { events, panel, overlay } = await setup()
        if (action === 'Escape') await userEvent.keyboard('{Escape}')
        else if (action === '遮罩') await userEvent.click(overlay, { position: { ...closePosition } })
        else await panel.getByRole('button', { name: action.replace('按钮', '') }).click()
        await expect.element(panel).not.toBeInTheDocument()
        expect(events).toEqual([action === '确认按钮' ? 'confirm' : 'cancel', 'open:false'])
    })

    it.each(['escape', 'pointer', 'interact'] as const)('阻止 %s 时保持打开并允许继续操作', async prevent => {
        const { events, panel, overlay } = await setup(prevent)
        if (prevent === 'escape') await userEvent.keyboard('{Escape}')
        else await userEvent.click(overlay, { position: { ...closePosition } })
        expect(events).toEqual([])
        await expect.element(panel).toBeVisible()
        await panel.getByRole('button', { name: '确认' }).click()
        expect(events).toEqual(['confirm', 'open:false'])
    })
})

describe('MessageBox 输入焦点', () => {
    it.each(['', '  '])('空白文案沿用本地化的名称、操作和错误提示 %#', async blank => {
        mounted = mount(defineComponent(() => () => h(MessageBox, {
            title: blank,
            message: blank,
            confirmButtonText: blank,
            cancelButtonText: blank,
            showInput: true,
            inputPattern: /^ok$/,
            inputErrorMessage: blank,
        })))
        const panel = page.getByRole('dialog', { name: '提示' })
        const input = panel.getByRole('textbox', { name: '提示' })
        await expect.element(input).toHaveFocus()
        await expect.element(panel.getByRole('button', { name: '取消' })).toBeVisible()
        await panel.getByRole('button', { name: '确认' }).click()
        await expect.element(input).toHaveAccessibleDescription('输入格式不正确')
        await expect.element(input).toHaveFocus()
    })

    it('打开后可直接输入，点击确认校验失败后可继续修改并提交', async () => {
        const message = '请输入分支名称'
        const error = '仅限小写英文字母'
        const result = showPrompt(message, {
            inputPattern: /^[a-z]+$/,
            inputErrorMessage: error,
            confirmButtonText: '创建',
        })
        const input = page.getByRole('textbox')
        await expect.element(input).toHaveFocus()
        await expect.element(input).toHaveAccessibleName(message)
        await userEvent.keyboard('demo1')
        await page.getByRole('button', { name: '创建' }).click()
        await expect.element(input).toHaveAttribute('aria-invalid', 'true')
        await expect.element(input).toHaveAccessibleDescription(error)
        await expect.element(input).toHaveFocus()
        await userEvent.keyboard('{Backspace}{Enter}')
        await expect(result).resolves.toEqual({ action: 'confirm', value: 'demo' })
    })

    it('较低层的输入框在上层对话框关闭后接收焦点', async () => {
        const upperLayer = 2400
        const lowerLayer = 800
        const upper = showDialog({
            title: '当前操作',
            description: '请先完成当前步骤',
            zIndex: upperLayer,
            footer: h('button', '继续'),
        })
        const button = page.getByRole('button', { name: '继续' })
        await expect.element(button).toHaveFocus()
        const message = '输入下一步名称'
        const result = showPrompt(message, { zIndex: lowerLayer })
        await expect.element(page.getByText(message)).toBeInTheDocument()
        await expect.element(button).toHaveFocus()
        await userEvent.keyboard('{Escape}')
        await expect(upper.promise).resolves.toMatchObject({ action: 'cancel' })
        await expect.element(page.getByRole('textbox', { name: message })).toHaveFocus()
        await userEvent.keyboard('{Escape}')
        await expect(result).resolves.toEqual({ action: 'cancel' })
    })

    it('仅有标题时以标题命名输入框并保留调用方指定的初始焦点', async () => {
        const title = '输入验证码'
        mounted = mount(defineComponent(() => () => h(MessageBox, {
            title,
            showInput: true,
            confirmButtonText: '验证',
            confirmButtonClass: 'confirm-verification',
            onOpenAutoFocus: (event: Event) => {
                event.preventDefault()
                const dialog = event.target as HTMLElement
                dialog.querySelector<HTMLButtonElement>('.confirm-verification')?.focus()
            },
        })))
        const input = page.getByRole('textbox', { name: title })
        await expect.element(input).toBeVisible()
        await expect.element(page.getByRole('button', { name: '验证' })).toHaveFocus()
    })
})
