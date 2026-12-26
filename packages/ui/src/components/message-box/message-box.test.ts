import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import MessageBox from './MessageBox.vue'
import {
    showMessageBox,
    showConfirm,
    showAlert,
    showPrompt,
} from './functional'
import * as envModule from '@/lib/env'
import { destroyBrutxUI } from '@/composables/destroyFallbacks'

describe('MessageBox Component & Functional API', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        document.body.innerHTML = ''
    })

    afterEach(() => {
        destroyBrutxUI()
        vi.restoreAllMocks()
        vi.useRealTimers()
        document.body.innerHTML = ''
    })

    describe('MessageBox.vue', () => {
        it('does not leave a portal shell mounted while closed', async () => {
            const wrapper = mount(MessageBox, {
                props: { open: false },
                attachTo: document.body,
            })

            await nextTick()
            expect(document.body.querySelector('[data-brutx-portal="message-box"]')).toBeNull()

            await wrapper.setProps({ open: true })
            await nextTick()
            expect(document.body.querySelector('[data-brutx-portal="message-box"]')).not.toBeNull()

            await wrapper.setProps({ open: false })
            await nextTick()
            vi.runAllTimers()
            await nextTick()
            expect(document.body.querySelector('[data-brutx-portal="message-box"]')).toBeNull()

            wrapper.unmount()
        })

        it('renders title, message, and action buttons properly', async () => {
            const wrapper = mount(MessageBox, {
                props: {
                    open: true,
                    title: '系统通知',
                    message: '您有一条新的系统公告。',
                    confirmButtonText: '收到',
                    cancelButtonText: '忽略',
                },
                attachTo: document.body,
            })

            await nextTick()
            expect(document.body.textContent).toContain('系统通知')
            expect(document.body.textContent).toContain('您有一条新的系统公告。')
            expect(document.body.textContent).toContain('收到')
            expect(document.body.textContent).toContain('忽略')

            wrapper.unmount()
        })

        it('emits confirm when confirm button is clicked', async () => {
            const wrapper = mount(MessageBox, {
                props: {
                    open: true,
                    title: '操作确认',
                },
                attachTo: document.body,
            })

            await nextTick()
            const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
            )
            expect(confirmBtn).toBeDefined()

            confirmBtn!.click()
            await nextTick()
            expect(wrapper.emitted('confirm')).toBeTruthy()
            expect(wrapper.emitted('update:open')).toEqual([[false]])

            wrapper.unmount()
        })

        it('emits cancel when cancel button is clicked', async () => {
            const wrapper = mount(MessageBox, {
                props: {
                    open: true,
                    title: '操作确认',
                },
                attachTo: document.body,
            })

            await nextTick()
            const cancelBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('取消') || b.textContent?.includes('Cancel')
            )
            expect(cancelBtn).toBeDefined()

            cancelBtn!.click()
            await nextTick()
            expect(wrapper.emitted('cancel')).toBeTruthy()
            expect(wrapper.emitted('update:open')).toEqual([[false]])

            wrapper.unmount()
        })

        it('validates input pattern in prompt mode and blocks submission on error', async () => {
            const wrapper = mount(MessageBox, {
                props: {
                    open: true,
                    title: '请输入邮箱',
                    showInput: true,
                    inputPattern: /^[\w.-]+@[\w.-]+\.\w+$/,
                    inputErrorMessage: '邮箱格式错误',
                },
                attachTo: document.body,
            })

            await nextTick()
            const input = document.body.querySelector('input')
            expect(input).not.toBeNull()

            // 输入不合规内容
            input!.value = 'invalid-email'
            input!.dispatchEvent(new Event('input'))
            await nextTick()

            const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
            )

            confirmBtn!.click()
            await nextTick()
            // 验证未触发 confirm
            expect(wrapper.emitted('confirm')).toBeFalsy()
            expect(document.body.textContent).toContain('邮箱格式错误')

            // 修改为合规内容
            input!.value = 'user@example.com'
            input!.dispatchEvent(new Event('input'))
            await nextTick()

            confirmBtn!.click()
            await nextTick()
            expect(wrapper.emitted('confirm')?.[0]).toEqual(['user@example.com'])

            wrapper.unmount()
        })

        it.each([
            { initial: '原名称', value: '新名称', valid: true },
            { initial: '', value: '新名称', valid: true },
            { initial: '原名称', value: 'invalid', valid: false },
        ])('submits the committed prompt value on the next Enter %#', async ({ initial, value, valid }) => {
            const wrapper = mount(MessageBox, {
                props: { open: true, showInput: true, inputValue: initial, inputPattern: /^新名称$/ },
                attachTo: document.body,
            })
            await nextTick()
            const input = document.querySelector('input')!
            const enter = (isComposing = false) => new KeyboardEvent('keydown', {
                key: 'Enter', bubbles: true, cancelable: true, isComposing,
            })

            vi.advanceTimersToNextFrame()
            input.dispatchEvent(new CompositionEvent('compositionstart'))
            input.value = value
            const selectingCandidate = enter(true)
            input.dispatchEvent(selectingCandidate)
            expect(selectingCandidate.defaultPrevented).toBe(false)
            expect(wrapper.emitted('confirm')).toBeUndefined()
            expect(wrapper.emitted('update:open')).toBeUndefined()
            expect(input.getAttribute('aria-invalid')).not.toBe('true')

            input.dispatchEvent(new CompositionEvent('compositionend'))
            await nextTick()
            input.dispatchEvent(enter())
            await nextTick()
            expect(wrapper.emitted('confirm')).toEqual(valid ? [[value]] : undefined)
            expect(wrapper.emitted('update:open')).toEqual(valid ? [[false]] : undefined)
            expect(input.getAttribute('aria-invalid') === 'true').toBe(!valid)
            wrapper.unmount()
        })

        it('does not mutate external global regex state across multiple validations', async () => {
            const globalRegex = /^[a-z]+$/g
            const wrapper = mount(MessageBox, {
                props: {
                    open: true,
                    title: '全局正则测试',
                    showInput: true,
                    inputPattern: globalRegex,
                },
                attachTo: document.body,
            })

            await nextTick()
            const input = document.body.querySelector('input')
            const confirmBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
            )

            // 第一次提交合法内容
            input!.value = 'hello'
            input!.dispatchEvent(new Event('input'))
            await nextTick()
            confirmBtn!.click()
            await nextTick()
            expect(wrapper.emitted('confirm')?.[0]).toEqual(['hello'])

            // 第二次提交相同合法内容（确保不会因为 lastIndex 累积而校验失败）
            confirmBtn!.click()
            await nextTick()
            expect(wrapper.emitted('confirm')?.[1]).toEqual(['hello'])
            expect(globalRegex.lastIndex).toBe(0)

            wrapper.unmount()
        })
    })

    describe('Functional APIs', () => {
        it('showMessageBox opens and resolves confirm action', async () => {
            const instance = showMessageBox({
                title: '命令式弹窗',
                message: '内容测试',
            })

            await nextTick()
            expect(document.body.textContent).toContain('命令式弹窗')
            expect(document.body.textContent).toContain('内容测试')

            const confirmBtn = Array.from(document.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
            )
            expect(confirmBtn).toBeDefined()
            confirmBtn!.click()
            destroyBrutxUI()

            const result = await instance.promise
            expect(result).toEqual({ action: 'confirm', value: undefined })
        })

        it('settles a programmatic close with cancel and retains explicit results', async () => {
            const closed = showMessageBox()
            const explicitClose = showMessageBox()
            const explicitDestroy = showMessageBox()

            closed.close()
            closed.destroy()
            const accepted = { action: 'confirm', value: '自定义结果' } as const
            explicitClose.close(accepted)
            explicitClose.destroy()
            explicitDestroy.destroy(accepted)

            await expect(closed.promise).resolves.toEqual({ action: 'cancel' })
            await expect(explicitClose.promise).resolves.toBe(accepted)
            await expect(explicitDestroy.promise).resolves.toBe(accepted)
        })

        it('settles direct and global destruction for handles and shortcuts', async () => {
            const direct = showMessageBox()
            const global = showMessageBox()
            const confirm = showConfirm('确认')
            const prompt = showPrompt('输入')
            const alert = showAlert('提示')

            direct.destroy()
            destroyBrutxUI()

            await expect(direct.promise).resolves.toEqual({ action: 'destroy' })
            await expect(global.promise).resolves.toEqual({ action: 'destroy' })
            await expect(confirm).resolves.toBe(false)
            await expect(prompt).resolves.toEqual({ action: 'destroy' })
            await expect(alert).resolves.toBeUndefined()
        })

        it('showConfirm resolves boolean true on confirm and false on cancel', async () => {
            const confirmPromise = showConfirm('确定要删除吗？')
            await nextTick()

            const confirmBtn = Array.from(document.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
            )
            confirmBtn!.click()

            const isConfirmed = await confirmPromise
            expect(isConfirmed).toBe(true)
        })

        it('showConfirm resolves false when cancel is clicked', async () => {
            const confirmPromise = showConfirm('确定要离开吗？')
            await nextTick()

            const cancelBtn = Array.from(document.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('取消') || b.textContent?.includes('Cancel')
            )
            cancelBtn!.click()

            const isConfirmed = await confirmPromise
            expect(isConfirmed).toBe(false)
        })

        it('showAlert renders single button and resolves on click', async () => {
            const alertPromise = showAlert('密码重置成功')
            await nextTick()

            expect(document.body.textContent).toContain('密码重置成功')
            const buttons = Array.from(document.querySelectorAll('button')).filter((b) =>
                !b.querySelector('svg.lucide-x')
            )
            // 只有确定按钮（无取消按钮）
            expect(buttons.length).toBe(1)

            buttons[0].click()
            await expect(alertPromise).resolves.toBeUndefined()
        })

        it('showPrompt collects user input with pattern matching', async () => {
            const promptPromise = showPrompt('请输入新昵称', {
                inputValue: 'BrutalUser',
            })
            await nextTick()

            const input = document.querySelector('input')
            expect(input).not.toBeNull()
            expect(input!.value).toBe('BrutalUser')

            const confirmBtn = Array.from(document.querySelectorAll('button')).find((b) =>
                b.textContent?.includes('确认') || b.textContent?.includes('Confirm')
            )
            confirmBtn!.click()

            const res = await promptPromise
            expect(res).toEqual({ action: 'confirm', value: 'BrutalUser' })
        })

        it('handles SSR environment gracefully', async () => {
            vi.spyOn(envModule, 'canUseDocumentBody').mockReturnValue(false)

            const instance = showMessageBox()
            instance.destroy({ action: 'destroy' })
            await expect(instance.promise).resolves.toEqual({ action: 'cancel' })

            const confirmed = await showConfirm('SSR Test')
            expect(confirmed).toBe(false)

            const promptRes = await showPrompt('SSR Prompt')
            expect(promptRes).toEqual({ action: 'cancel' })

            await expect(showAlert('SSR Alert')).resolves.toBeUndefined()
        })
    })
})
