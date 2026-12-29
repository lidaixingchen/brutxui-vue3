import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { AlertDialogRoot, DialogRoot } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import MessageBox from '../message-box/MessageBox.vue'
import Button from '../button/Button.vue'
import SheetContent from '../sheet/SheetContent.vue'
import SheetTitle from '../sheet/SheetTitle.vue'
import SheetDescription from '../sheet/SheetDescription.vue'
import AlertDialogContent from '../alert-dialog/AlertDialogContent.vue'
import AlertDialogTitle from '../alert-dialog/AlertDialogTitle.vue'
import AlertDialogDescription from '../alert-dialog/AlertDialogDescription.vue'
import AlertDialogCancel from '../alert-dialog/AlertDialogCancel.vue'
import DialogContent from './DialogContent.vue'
import DialogDescription from './DialogDescription.vue'
import DialogEnhanced from './DialogEnhanced.vue'
import DialogTitle from './DialogTitle.vue'
import '../../../dist/styles.css'

let mounted: ReturnType<typeof mount> | undefined

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

const title = '开放范围'
const explanation = '阅读设置说明后，选择是否继续。'
const next = '继续'
const cancel = '取消'
const entry = '选择范围'
const panels = [
    { name: 'Dialog', render: () => h(DialogContent, { showCloseButton: false }, dialogBody) },
    { name: 'DialogEnhanced', render: () => h(DialogEnhanced, { resizable: true, showCloseButton: false }, dialogBody) },
    { name: 'Sheet', render: () => h(SheetContent, null, () => [
        h(SheetTitle, null, () => title),
        h(SheetDescription, { class: 'h-screen' }, () => explanation),
        h(Button, null, () => next),
    ]) },
]

function dialogBody() {
    return [
        h(DialogTitle, null, () => title),
        h(DialogDescription, { class: 'h-screen' }, () => explanation),
        h(Button, null, () => next),
    ]
}

function expectInView(button: Element, viewport: Element) {
    const box = button.getBoundingClientRect()
    const bounds = viewport.getBoundingClientRect()
    expect(box.top).toBeGreaterThanOrEqual(bounds.top)
    expect(box.bottom).toBeLessThanOrEqual(bounds.bottom)
}

describe('长内容的键盘焦点', () => {
    it.each(panels)('$name 面板焦点环位于边框内，转入操作区后保留硬阴影', async ({ render }) => {
        await userEvent.keyboard('{Tab}')
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, render)))
        const panel = page.getByRole('dialog')
        await expect.element(panel).toHaveFocus()
        const focused = getComputedStyle(panel.element()).boxShadow
        expect(focused).toContain('inset')
        await userEvent.keyboard('{Tab}')
        await expect.element(panel.getByRole('button', { name: next })).toHaveFocus()
        const resting = getComputedStyle(panel.element()).boxShadow
        expect(resting).not.toContain('inset')
        expect(resting).not.toBe('none')
    })

    it.each(panels)('$name 打开时保留开头，Tab 可到达屏外操作', async ({ render }) => {
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, render)))
        const panel = page.getByRole('dialog')
        const action = panel.getByRole('button', { name: next })
        await expect.element(panel).toBeVisible()
        expect(document.activeElement).toBe(panel.element())
        const viewport = action.element().parentElement!
        expect(viewport.scrollTop).toBe(0)
        await userEvent.keyboard('{Tab}')
        await expect.element(action).toHaveFocus()
        expectInView(action.element(), viewport)
    })

    it('长消息框先显示开头和焦点环，Tab 可见地进入确认操作', async () => {
        await userEvent.keyboard('{Tab}')
        mounted = mount(defineComponent(() => () => h(MessageBox, {
            open: true,
            title,
            message: explanation.repeat(100),
            showCloseButton: false,
            showCancelButton: false,
            confirmButtonText: next,
        })))
        const panel = page.getByRole('dialog')
        await expect.element(panel).toHaveFocus()
        expect(panel.element().scrollTop).toBe(0)
        expect(getComputedStyle(panel.element()).boxShadow).toContain('inset')
        expect(getComputedStyle(panel.element().querySelector('p')!).userSelect).not.toBe('none')
        await userEvent.keyboard('{Tab}')
        const action = panel.getByRole('button', { name: next })
        await expect.element(action).toHaveFocus()
        expectInView(action.element(), panel.element())
    })

    it('长消息框要求输入时显示输入框并把键盘焦点交给它', async () => {
        mounted = mount(defineComponent(() => () => h(MessageBox, {
            open: true,
            title,
            message: explanation.repeat(100),
            showInput: true,
        })))
        const panel = page.getByRole('dialog')
        const input = panel.getByRole('textbox')
        await expect.element(input).toHaveFocus()
        expectInView(input.element(), panel.element())
    })

    it('警告面板的取消按钮在屏外时保留开头，Tab 可见地切换至取消按钮', async () => {
        mounted = mount(defineComponent(() => () => h(AlertDialogRoot, { defaultOpen: true }, () => [
            h(AlertDialogContent, null, () => [
                h(AlertDialogTitle, null, () => title),
                h(AlertDialogDescription, { class: 'h-screen' }, () => explanation),
                h(AlertDialogCancel, null, () => cancel),
            ]),
        ])))
        const panel = page.getByRole('alertdialog')
        await expect.element(panel).toBeVisible()
        expect(document.activeElement).toBe(panel.element())
        expect(panel.element().scrollTop).toBe(0)
        await userEvent.keyboard('{Tab}')
        const action = panel.getByRole('button', { name: cancel })
        await expect.element(action).toHaveFocus()
        expectInView(action.element(), panel.element())
    })

    it.each(['抽屉', '警告框', '对话框', '增强对话框', '消息框'])('%s 对同一个焦点和键盘事件只通知调用方一次', async variant => {
        const onFocusin = vi.fn()
        const onKeydown = vi.fn()
        const onKeydownCapture = vi.fn()
        const listeners = { onFocusin, onKeydown, onKeydownCapture }
        const alert = variant === '警告框'
        const content = () => [
            h(DialogTitle, null, () => title),
            h(DialogDescription, null, () => explanation),
            h(Button, null, () => cancel),
        ]
        mounted = mount(defineComponent(() => () => {
            if (variant === '消息框') {
                return h(MessageBox, {
                    ...listeners,
                    open: true,
                    title,
                    message: explanation,
                    showCloseButton: false,
                    cancelButtonText: cancel,
                })
            }
            if (alert) {
                return h(AlertDialogRoot, { defaultOpen: true }, () => h(AlertDialogContent, listeners, () => [
                    h(AlertDialogTitle, null, () => title),
                    h(AlertDialogDescription, null, () => explanation),
                    h(AlertDialogCancel, null, () => cancel),
                ]))
            }
            return h(DialogRoot, { defaultOpen: true }, () => {
                if (variant === '对话框') return h(DialogContent, listeners, content)
                if (variant === '增强对话框') return h(DialogEnhanced, listeners, content)
                return h(SheetContent, listeners, () => [
                    h(SheetTitle, null, () => title),
                    h(SheetDescription, null, () => explanation),
                    h(Button, null, () => cancel),
                ])
            })
        }))
        const action = page.getByRole('button', { name: cancel })
        await expect.element(action).toHaveFocus()
        const panel = page.getByRole(alert ? 'alertdialog' : 'dialog')
        panel.element().focus()
        onFocusin.mockClear()
        action.element().focus()
        await userEvent.keyboard('{F2}')
        expect.soft(onKeydown).toHaveBeenCalledTimes(1)
        expect.soft(onKeydownCapture).toHaveBeenCalledTimes(1)
        expect(onFocusin).toHaveBeenCalledTimes(1)
    })

    it.each(['屏外', '部分可见'])('业务方接管打开焦点后保留%s控件与滚动位置', async placement => {
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, () => [
            h(DialogContent, {
                onOpenAutoFocus: (event: Event) => {
                    event.preventDefault()
                    const panel = event.target as HTMLElement
                    const field = panel.querySelector<HTMLElement>('#assigned-field')!
                    if (placement === '部分可见') {
                        const box = field.getBoundingClientRect()
                        const bottom = panel.getBoundingClientRect().top + panel.clientTop + panel.clientHeight
                        const description = panel.querySelector<HTMLElement>('p')!
                        description.style.height = `${description.offsetHeight + bottom - box.top - box.height / 2}px`
                    }
                    field.focus({ preventScroll: true })
                },
            }, () => [
                h(DialogTitle, null, () => title),
                h(DialogDescription, { class: 'h-screen' }, () => explanation),
                h(Button, { id: 'assigned-field' }, () => next),
            ]),
        ])))
        const panel = page.getByRole('dialog')
        await expect.element(panel.getByRole('button', { name: next })).toHaveFocus()
        expect(panel.element().scrollTop).toBe(0)
    })

    it('内容增高后仅有的焦点项仍可通过 Tab 显示', async () => {
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, () => [
            h(DialogEnhanced, { resizable: true, showCloseButton: false }, () => [
                h(DialogTitle, null, () => title),
                h(DialogDescription, null, () => explanation),
                h(Button, null, () => next),
            ]),
        ])))
        const action = page.getByRole('button', { name: next })
        await expect.element(action).toHaveFocus()
        const viewport = action.element().parentElement!
        const description = viewport.querySelector('p')!
        description.style.height = `${window.innerHeight}px`
        viewport.scrollTop = 0
        expect(action.element().getBoundingClientRect().top).toBeGreaterThan(viewport.getBoundingClientRect().bottom)
        await userEvent.keyboard('{Tab}')
        await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0)
        await expect.element(action).toHaveFocus()
        expectInView(action.element(), viewport)
    })

    it('从首项向前循环到末项再返回时显示当前按钮', async () => {
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, () => [
            h(DialogContent, { showCloseButton: false }, () => [
                h(Button, null, () => entry),
                ...dialogBody(),
            ]),
        ])))
        const panel = page.getByRole('dialog')
        const first = panel.getByRole('button', { name: entry })
        const last = panel.getByRole('button', { name: next })
        await expect.element(first).toHaveFocus()
        await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
        await expect.element(last).toHaveFocus()
        expectInView(last.element(), panel.element())
        await userEvent.keyboard('{Tab}')
        await expect.element(first).toHaveFocus()
        expectInView(first.element(), panel.element())
    })
})
