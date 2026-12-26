import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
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

describe('MessageBox 输入焦点', () => {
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
