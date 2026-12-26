import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { AlertDialogRoot, AlertDialogTrigger, AlertDialogContent as RekaAlertDialogContent } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import AlertDialogAction from './AlertDialogAction.vue'
import AlertDialogCancel from './AlertDialogCancel.vue'
import AlertDialogContent from './AlertDialogContent.vue'
import AlertDialogDescription from './AlertDialogDescription.vue'
import AlertDialogHeader from './AlertDialogHeader.vue'
import AlertDialogFooter from './AlertDialogFooter.vue'
import AlertDialogTitle from './AlertDialogTitle.vue'
import vitepressReset from '../../../../../apps/docs/node_modules/vitepress/dist/client/theme-default/styles/base.css?raw'
import docsStyles from '../../../../../apps/docs/.vitepress/theme/style.css?raw'
import '../../../dist/styles.css'

const actionVariants = ['default', 'primary', 'danger'] as const
const mobileViewport = { width: 320, height: 720 }
const desktopViewport = { width: 1024, height: 768 }

async function openAlertDialog(variant?: typeof actionVariants[number]) {
    const wrapper = mount(defineComponent({
        setup: () => () => h('div', { 'data-brutx-preview': '' }, [
            h(Button, { variant }, () => '参考样式'),
            h(AlertDialogRoot, {}, () => [
                h(AlertDialogTrigger, {}, () => '打开确认框'),
                h(AlertDialogContent, {}, () => [
                    h(AlertDialogHeader, {}, () => [
                        h(AlertDialogTitle, {}, () => '确认操作'),
                        h(AlertDialogDescription, {}, () => '请确认是否继续'),
                    ]),
                    h(AlertDialogFooter, {}, () => [
                        h(AlertDialogCancel, {}, () => '取消'),
                        h(AlertDialogAction, { variant }, () => '继续'),
                    ]),
                ]),
            ]),
        ]),
    }))
    onTestFinished(wrapper.unmount)

    await page.getByRole('button', { name: '打开确认框' }).click()
    const panel = page.getByRole('alertdialog')
    const cancel = panel.getByRole('button', { name: '取消' })
    const action = panel.getByRole('button', { name: '继续' })
    await expect.element(cancel).toHaveFocus()
    return { action: action.element(), cancel: cancel.element(), reference: wrapper.element.querySelector('button')! }
}

describe('AlertDialog Browser Integration (Chromium)', () => {
    it.each(actionVariants)('matches the background of a %s button and initially focuses cancel', async variant => {
        const { action, reference } = await openAlertDialog(variant === 'default' ? undefined : variant)
        expect(getComputedStyle(action).backgroundColor).toBe(getComputedStyle(reference).backgroundColor)
        expect(action.hasAttribute('variant')).toBe(false)
    })

    it.each(['light', 'dark'])('retains component styles in the %s docs theme after teleporting', async theme => {
        document.documentElement.classList.toggle('dark', theme === 'dark')
        const styles = document.head.appendChild(document.createElement('style'))
        styles.textContent = [vitepressReset, docsStyles]
            .map(css => css.replace(/^@import\s+[^;]+;/gmu, '')).join('\n')
        onTestFinished(() => {
            styles.remove()
            document.documentElement.classList.remove('dark')
        })
        const { action, reference } = await openAlertDialog('danger')
        const readStyle = (element: Element) => {
            const { backgroundColor, borderTopWidth, paddingInlineStart } = getComputedStyle(element)
            return { backgroundColor, borderTopWidth, paddingInlineStart }
        }
        const referenceStyle = readStyle(reference)
        expect(Number.parseFloat(referenceStyle.borderTopWidth)).toBeGreaterThan(0)
        expect(Number.parseFloat(referenceStyle.paddingInlineStart)).toBeGreaterThan(0)
        expect(readStyle(action)).toEqual(referenceStyle)

        const siteButton = document.body.appendChild(document.createElement('button'))
        siteButton.className = reference.className
        onTestFinished(() => siteButton.remove())
        expect(Number.parseFloat(readStyle(siteButton).borderTopWidth)).toBe(0)
        expect(Number.parseFloat(readStyle(siteButton).paddingInlineStart)).toBe(0)
    })

    it('独立使用 Reka 面板时由原语将焦点交给取消按钮', async () => {
        const wrapper = mount(defineComponent(() => () => h(AlertDialogRoot, { defaultOpen: true }, () =>
            h(RekaAlertDialogContent, {}, () => [
                h(AlertDialogTitle, {}, () => '清理草稿？'),
                h(AlertDialogDescription, {}, () => '请确认草稿名称。'),
                h(AlertDialogAction, { variant: 'danger' }, () => '删除草稿'),
                h(AlertDialogCancel, {}, () => '保留草稿'),
            ]))))
        onTestFinished(wrapper.unmount)
        await expect.element(page.getByRole('button', { name: '保留草稿' })).toHaveFocus()
    })

    it.each(['省略', '禁用', '隐藏'] as const)('取消按钮%s时先聚焦面板，回车不会直接执行确认', async state => {
        const submit = vi.fn()
        const wrapper = mount(defineComponent(() => () => h(AlertDialogRoot, { defaultOpen: true }, () =>
            h(AlertDialogContent, {}, () => [
                h(AlertDialogTitle, {}, () => '清理草稿？'),
                h(AlertDialogDescription, {}, () => '请确认草稿名称。'),
                state === '省略' ? null : h(AlertDialogCancel, { disabled: state === '禁用', hidden: state === '隐藏' }, () => '保留草稿'),
                h(AlertDialogAction, { variant: 'danger', onClick: submit }, () => '删除草稿'),
            ]))))
        onTestFinished(wrapper.unmount)

        const panel = page.getByRole('alertdialog')
        await expect.element(panel).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(submit).not.toHaveBeenCalled()
        await expect.element(panel).toBeVisible()
        await userEvent.keyboard('{Tab}')
        await expect.element(page.getByRole('button', { name: '删除草稿' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(submit).toHaveBeenCalledTimes(1)
    })

    it.each(['默认焦点', '自定义焦点'])('%s保持单次落点，确认按钮排在前面也可以安全打开', async choice => {
        const trace: string[] = []
        const wrapper = mount(defineComponent(() => () => h(AlertDialogRoot, { defaultOpen: true }, () =>
            h(AlertDialogContent, {
                onOpenAutoFocus(event: Event) {
                    if (choice === '自定义焦点') {
                        event.preventDefault()
                        const panel = event.target as HTMLElement
                        panel.querySelector<HTMLElement>('h2')?.focus()
                    }
                },
                onFocusin(event: FocusEvent) {
                    trace.push((event.target as HTMLElement).textContent ?? '')
                },
            }, () => [
                h(AlertDialogTitle, { tabindex: -1 }, () => '清理草稿？'),
                h(AlertDialogDescription, {}, () => '请确认草稿名称。'),
                h(AlertDialogAction, { variant: 'danger' }, () => '删除草稿'),
                h(AlertDialogCancel, { asChild: true }, () => h(Button, { variant: 'outline' }, () => '保留草稿')),
            ]))))
        onTestFinished(wrapper.unmount)

        const expected = choice === '自定义焦点' ? '清理草稿？' : '保留草稿'
        await expect.element(page.getByRole('alertdialog')).toBeVisible()
        expect(document.activeElement?.textContent).toBe(expected)
        expect(trace).toEqual([expected])
    })

    it.each(['标题', '描述'])('长连续%s在窄屏面板内换行，操作按钮保持完整', async member => {
        const original = { width: window.innerWidth, height: window.innerHeight }
        onTestFinished(async () => { await page.viewport(original.width, original.height) })
        await page.viewport(mobileViewport.width, mobileViewport.height)
        const identifier = 'releaseCandidate'.repeat(5)
        const wrapper = mount(defineComponent(() => () => h(AlertDialogRoot, { defaultOpen: true }, () =>
            h(AlertDialogContent, {}, () => [
                h(AlertDialogHeader, {}, () => [
                    h(AlertDialogTitle, {}, () => member === '标题' ? identifier : '清理草稿？'),
                    h(AlertDialogDescription, {}, () => member === '描述' ? identifier : '请确认草稿名称。'),
                ]),
                h(AlertDialogFooter, {}, () => [
                    h(AlertDialogCancel, {}, () => '保留草稿'),
                    h(AlertDialogAction, { variant: 'danger' }, () => '删除草稿'),
                ]),
            ]))))
        onTestFinished(wrapper.unmount)
        const panel = page.getByRole('alertdialog')
        await expect.element(panel).toBeVisible()
        const element = panel.element()
        expect(element.scrollWidth).toBe(element.clientWidth)
        for (const button of element.querySelectorAll('button')) {
            const bounds = button.getBoundingClientRect()
            expect(bounds.left).toBeGreaterThan(element.getBoundingClientRect().left)
            expect(bounds.right).toBeLessThan(element.getBoundingClientRect().right)
        }
    })

    it('gives the vertical action group clearance and preserves the desktop row', async () => {
        const originalViewport = { width: window.innerWidth, height: window.innerHeight }
        onTestFinished(async () => {
            await page.viewport(originalViewport.width, originalViewport.height)
        })
        await page.viewport(mobileViewport.width, mobileViewport.height)
        const { action, cancel } = await openAlertDialog()

        const footer = action.parentElement!
        const header = footer.previousElementSibling!
        expect(Number.parseFloat(getComputedStyle(header).borderBottomWidth)).toBeGreaterThan(0)
        expect(getComputedStyle(footer).borderTopWidth).toBe('0px')
        expect(getComputedStyle(footer).paddingTop).toBe('0px')

        const shadowOffset = Number.parseFloat(getComputedStyle(action).getPropertyValue('--brutal-shadow-offset-y'))
        const verticalGap = cancel.getBoundingClientRect().top - action.getBoundingClientRect().bottom
        expect(verticalGap).toBeGreaterThan(shadowOffset)

        await page.viewport(desktopViewport.width, desktopViewport.height)
        expect(cancel.getBoundingClientRect().top).toBe(action.getBoundingClientRect().top)
        expect(cancel.getBoundingClientRect().right).toBeLessThan(action.getBoundingClientRect().left)

        await userEvent.keyboard('[Escape]')
        await expect.element(page.getByRole('button', { name: '打开确认框' })).toHaveFocus()
    })
})
