import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DialogRoot, DialogTrigger } from 'reka-ui'
import Button from '../button/Button.vue'
import DialogContent from './DialogContent.vue'
import DialogDescription from './DialogDescription.vue'
import DialogEnhanced from './DialogEnhanced.vue'
import DialogTitle from './DialogTitle.vue'
import DialogTestFixture from '@/test/fixtures/DialogTestFixture.vue'
import NestedDialogTestFixture from '@/test/fixtures/NestedDialogTestFixture.vue'
import { showDialog, type DialogResult } from './functional'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'

const MINIMUM_TARGET_SIZE = 24

describe('Dialog Browser Integration (Chromium)', () => {
    let host: HTMLDivElement | null = null
    let mounted: ReturnType<typeof mount> | undefined

    beforeEach(() => {
        host = document.createElement('div')
        document.body.appendChild(host)
    })

    afterEach(() => {
        mounted?.unmount()
        mounted = undefined
        if (host && host.parentNode) {
            host.parentNode.removeChild(host)
            host = null
        }
        document.body.style.overflow = ''
        document.body.style.pointerEvents = ''
    })

    it('manages initial focus, focus trap, and returns focus on close', async () => {
        const wrapper = mounted = mount(DialogTestFixture, { attachTo: host! })
        const vm = wrapper.vm as unknown as { open: boolean }

        const trigger = document.getElementById('trigger-btn') as HTMLButtonElement
        expect(trigger).not.toBeNull()

        trigger.focus()
        expect(document.activeElement).toBe(trigger)

        // 打开弹窗
        vm.open = true
        await nextTick()
        await new Promise(r => setTimeout(r, 100))

        // 验证初始焦点进入弹窗内
        const activeEl = document.activeElement
        const dialogContent = document.getElementById('dialog-content')
        expect(dialogContent).not.toBeNull()
        expect(dialogContent!.contains(activeEl)).toBe(true)

        const panel = dialogContent!.closest('[role="dialog"]')!
        const firstInput = document.getElementById('dialog-input-1')!
        const closeButton = panel.querySelector('button')!

        firstInput.focus()
        await userEvent.tab({ shift: true })
        expect(document.activeElement).toBe(closeButton)
        await userEvent.tab()
        expect(document.activeElement).toBe(firstInput)

        await userEvent.keyboard('[Escape]')
        await expect.poll(() => vm.open).toBe(false)
        await expect.poll(() => document.activeElement).toBe(trigger)
    })

    it.each([
        { keepInvoker: true, externalFocus: false, expected: 'nested-invoker' },
        { keepInvoker: false, externalFocus: false, expected: 'outer-first-input' },
        { keepInvoker: true, externalFocus: true, expected: 'selected-after-close' },
    ])('restores nested dialog focus to $expected', async ({ keepInvoker, externalFocus, expected }) => {
        const innerOpen = ref(false)
        const showInvoker = ref(true)
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, {}, () => [
                h(DialogTrigger, { id: 'outer-opener' }, () => '外层'),
                h(DialogContent, {}, () => [
                    h(DialogTitle, {}, () => '外层标题'),
                    h(DialogDescription, {}, () => '外层说明'),
                    h('input', { id: 'outer-first-input' }),
                    h('button', { id: 'selected-after-close' }, '指定焦点'),
                    h(DialogRoot, {
                        open: innerOpen.value,
                        'onUpdate:open': (value: boolean) => {
                            innerOpen.value = value
                            if (!value && !keepInvoker) showInvoker.value = false
                        },
                    }, () => [
                        showInvoker.value ? h(DialogTrigger, { id: 'nested-invoker' }, () => '内层') : null,
                        h(DialogContent, {
                            onCloseAutoFocus: (event: Event) => {
                                if (!externalFocus) return
                                event.preventDefault()
                                const selected = document.getElementById('selected-after-close')!
                                new MutationObserver((_, observer) => {
                                    if (selected.closest('[inert]')) return
                                    observer.disconnect()
                                    selected.focus()
                                }).observe(selected.closest('[data-dialog-surface]')!, { attributeFilter: ['inert'] })
                                if (!selected.closest('[inert]')) selected.focus()
                            },
                        }, () => [
                            h(DialogTitle, {}, () => '内层标题'),
                            h(DialogDescription, {}, () => '内层说明'),
                            h('input', { id: 'inner-input' }),
                        ]),
                    ]),
                ]),
            ]),
        }), { attachTo: host! })

        await userEvent.click(document.getElementById('outer-opener')!)
        const invoker = document.getElementById('nested-invoker')!
        await userEvent.click(invoker)
        await expect.poll(() => document.activeElement?.id).toBe('inner-input')
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement?.id).toBe(expected)
    })

    it('handles nested dialog escape sequence and restores scroll state', async () => {
        const wrapper = mounted = mount(NestedDialogTestFixture, { attachTo: host! })
        const vm = wrapper.vm as unknown as { outerOpen: boolean; innerOpen: boolean }

        // 1. 打开外层弹窗
        vm.outerOpen = true
        await nextTick()
        await new Promise(r => setTimeout(r, 100))
        expect(document.getElementById('outer-content')).not.toBeNull()

        // 2. 打开内层嵌套弹窗
        vm.innerOpen = true
        await nextTick()
        await new Promise(r => setTimeout(r, 100))
        expect(document.getElementById('inner-content')).not.toBeNull()

        // 3. 模拟在内层弹窗按 Escape
        const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
        document.activeElement?.dispatchEvent(escapeEvent)
        await nextTick()
        await new Promise(r => setTimeout(r, 100))

        // 验证内层弹窗由于 Escape 自动关闭，外层弹窗依然保持开启
        expect(vm.innerOpen).toBe(false)
        await expect.poll(() => document.getElementById('inner-content')).toBeNull()
        expect(document.getElementById('outer-content')).not.toBeNull()

        // 4. 关闭外层弹窗
        vm.outerOpen = false
        await nextTick()
        await new Promise(r => setTimeout(r, 100))

        // 5. 验证弹窗彻底卸载后滚动与交互状态复原
        wrapper.unmount()
        mounted = undefined
        expect(document.body.style.pointerEvents).not.toBe('none')
    })
})

function findDialogContent() {
    return document.querySelector<HTMLElement>('[role="dialog"]')
}

describe('DialogEnhanced Browser Integration (Chromium)', () => {
    let mounted: ReturnType<typeof mount> | undefined
    let imperative: ReturnType<typeof showDialog> | undefined
    let originalViewport: { width: number; height: number } | undefined
    const desktopViewport = { width: 1100, height: 720 }

    async function useDesktopViewport() {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(desktopViewport.width, desktopViewport.height)
    }

    afterEach(async () => {
        imperative?.destroy()
        imperative = undefined
        mounted?.unmount()
        mounted = undefined
        if (originalViewport) {
            await page.viewport(originalViewport.width, originalViewport.height)
            originalViewport = undefined
        }
    })

    function mountEnhanced({
        attrs,
        beforeClose,
        controlled = false,
        geometry = false,
        draggable = geometry,
        forceMount = false,
        initialPosition,
    }: {
        attrs?: Record<string, unknown>
        beforeClose?: () => boolean | Promise<boolean>
        controlled?: boolean
        geometry?: boolean
        forceMount?: boolean
        draggable?: boolean
        initialPosition?: { x: number; y: number }
    } = {}) {
        const open = ref(false)
        const close = vi.fn()
        const rootUpdate = vi.fn((value: boolean) => {
            if (value) open.value = value
        })
        const contentUpdate = vi.fn()
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, {
                open: controlled ? open.value : undefined,
                'onUpdate:open': rootUpdate,
            }, () => [
                h(DialogTrigger, {}, () => '打开对话框'),
                h(DialogEnhanced, {
                    ...attrs,
                    beforeClose,
                    draggable,
                    resizable: geometry,
                    forceMount,
                    initialPosition,
                    dragHandle: '#geometry-handle',
                    class: geometry ? 'h-48' : undefined,
                    onClose: close,
                    'onUpdate:open': contentUpdate,
                }, () => [
                    h(DialogTitle, {}, () => h('span', { id: 'geometry-handle' }, '标题')),
                    h(DialogDescription, {}, () => '内容说明'),
                ]),
            ]),
        }))
        const trigger = mounted.element.querySelector<HTMLButtonElement>('button')!
        return { trigger, open, close, rootUpdate, contentUpdate }
    }

    const dismiss = {
        button: () => userEvent.click(findDialogContent()!.querySelector('button')!),
        Escape: () => userEvent.keyboard('[Escape]'),
        overlay: () => {
            const overlay = document.querySelector<HTMLElement>('.bg-brutal-overlay')!
            return userEvent.click(overlay, { position: { x: 16, y: 16 } })
        },
    }

    async function renderedContent() {
        await expect.poll(findDialogContent).not.toBeNull()
        const content = findDialogContent()!
        await Promise.all(content.getAnimations().map(animation => animation.finished))
        return content
    }

    function pointer(type: string, target: EventTarget, x: number, y: number) {
        target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }))
    }

    function resize(content: HTMLElement, corner: string, dx: number, dy: number) {
        const handle = content.querySelector(`.cursor-${corner}-resize`)!
        const { x, y } = handle.getBoundingClientRect()
        pointer('pointerdown', handle, x, y)
        pointer('pointermove', document, x + dx, y + dy)
        pointer('pointerup', document, x + dx, y + dy)
        return nextTick()
    }

    it.each([false, true])('传递面板属性、焦点和键盘事件，保持挂载 %s', async forceMount => {
        const name = '个人设置'
        const field = 'dialog-field'
        const color = 'blue'
        const onOpenAutoFocus = vi.fn((event: Event) => {
            event.preventDefault()
            const panel = event.target as HTMLElement
            const handle = panel.querySelector<HTMLElement>('#geometry-handle')!
            handle.tabIndex = -1
            handle.focus({ preventScroll: true })
        })
        const onCloseAutoFocus = vi.fn()
        const onKeydown = vi.fn()
        const { trigger } = mountEnhanced({
            forceMount,
            attrs: {
                'aria-label': name,
                'data-field': field,
                style: { '--field-color': color },
                dir: 'rtl',
                onOpenAutoFocus,
                onCloseAutoFocus,
                onKeydown,
            },
        })
        await userEvent.click(trigger)
        const panel = await renderedContent()
        expect(panel.getAttribute('aria-label')).toBe(name)
        expect(panel.dataset.field).toBe(field)
        expect(panel.style.getPropertyValue('--field-color')).toBe(color)
        expect(getComputedStyle(panel).direction).toBe('rtl')
        expect(onOpenAutoFocus).toHaveBeenCalledTimes(1)
        expect(document.activeElement).toBe(panel.querySelector('#geometry-handle'))
        await userEvent.keyboard('{F2}')
        expect(onKeydown).toHaveBeenCalledTimes(1)
        await dismiss.Escape()
        await expect.poll(() => document.activeElement).toBe(trigger)
        expect(onCloseAutoFocus).toHaveBeenCalledTimes(1)
    })

    it.each(['Escape', 'overlay'] as const)('允许调用方在关闭校验前取消 %s', async entry => {
        const beforeClose = vi.fn(() => true)
        const intercept = vi.fn((event: Event) => event.preventDefault())
        const { trigger } = mountEnhanced({
            beforeClose,
            attrs: { onEscapeKeyDown: intercept, onPointerDownOutside: intercept },
        })
        await userEvent.click(trigger)
        const panel = await renderedContent()
        await dismiss[entry]()
        expect(intercept).toHaveBeenCalledTimes(1)
        expect(beforeClose).not.toHaveBeenCalled()
        expect(panel.dataset.state).toBe('open')
        await dismiss.button()
        expect(beforeClose).toHaveBeenCalledTimes(1)
        await expect.poll(() => document.activeElement).toBe(trigger)
    })

    it('调用方取消指针按下时保持面板位置和尺寸', async () => {
        const cancel = vi.fn((event: Event) => event.preventDefault())
        const { trigger } = mountEnhanced({ geometry: true, attrs: { onPointerdownCapture: cancel } })
        await userEvent.click(trigger)
        const panel = await renderedContent()
        const handle = panel.querySelector('#geometry-handle')!
        const { x, y, width, height } = panel.getBoundingClientRect()
        const delta = width / 8
        pointer('pointerdown', handle, x, y)
        pointer('pointermove', document, x + delta, y + delta)
        pointer('pointerup', document, x + delta, y + delta)
        await nextTick()
        await resize(panel, 'se', delta, delta)
        expect(cancel).toHaveBeenCalledTimes(2)
        expect(panel.getBoundingClientRect()).toMatchObject({ x, y, width, height })
    })

    it.each(Object.keys(dismiss) as (keyof typeof dismiss)[])(
        'applies the same pending, denied and approved close behavior for %s',
        async (entry) => {
            let settle!: (result: boolean) => void
            const beforeClose = vi.fn(() => new Promise<boolean>(resolve => { settle = resolve }))
            const { trigger, close, rootUpdate, contentUpdate } = mountEnhanced({ beforeClose })
            await userEvent.click(trigger)
            await expect.poll(() => findDialogContent()?.dataset.state).toBe('open')

            await dismiss[entry]()
            await dismiss.Escape()
            expect(beforeClose).toHaveBeenCalledTimes(1)
            expect(findDialogContent()?.dataset.state).toBe('open')
            expect(close).not.toHaveBeenCalled()
            settle(false)
            await nextTick()
            expect(findDialogContent()?.dataset.state).toBe('open')
            expect(contentUpdate).not.toHaveBeenCalled()
            expect(rootUpdate.mock.calls).toEqual([[true]])

            await dismiss[entry]()
            expect(beforeClose).toHaveBeenCalledTimes(2)
            settle(true)
            await expect.poll(findDialogContent).toBeNull()
            await expect.poll(() => document.activeElement).toBe(trigger)
            expect(close).toHaveBeenCalledTimes(1)
            expect(contentUpdate.mock.calls).toEqual([[false]])
            expect(rootUpdate.mock.calls).toEqual([[true], [false]])
        },
    )

    it('keeps the controlled state and scopes pending approval to the current opening', async () => {
        const approvals: ((result: boolean) => void)[] = []
        const beforeClose = () => new Promise<boolean>(resolve => approvals.push(resolve))
        const { trigger, open, close, rootUpdate } = mountEnhanced({ controlled: true, beforeClose })
        await userEvent.click(trigger)
        await dismiss.button()
        expect(findDialogContent()?.dataset.state).toBe('open')

        open.value = false
        await expect.poll(findDialogContent).toBeNull()
        await userEvent.click(trigger)
        await dismiss.Escape()
        approvals[0]!(true)
        await nextTick()
        expect(close).not.toHaveBeenCalled()
        expect(findDialogContent()?.dataset.state).toBe('open')

        approvals[1]!(true)
        await expect.poll(() => close.mock.calls.length).toBe(1)
        expect(rootUpdate.mock.calls).toEqual([[true], [true], [false]])
        expect(findDialogContent()?.dataset.state).toBe('open')
    })

    it('resolves implicit cancellation once and keeps the explicit footer result', async () => {
        const beforeClose = vi.fn(() => true)
        const onCancel = vi.fn()
        const options = { title: '标题', description: '内容说明', beforeClose, onCancel }
        imperative = showDialog(options)
        await expect.poll(findDialogContent).not.toBeNull()
        await dismiss.button()
        await expect(imperative.promise).resolves.toEqual({ action: 'cancel' })
        expect(beforeClose).toHaveBeenCalledTimes(1)
        expect(onCancel).toHaveBeenCalledTimes(1)
        imperative.destroy()

        imperative = showDialog({
            ...options,
            footer: ({ close }: { close: (result?: DialogResult) => void }) =>
                h(Button, { onClick: () => close({ action: 'confirm' }) }, () => '确定'),
        })
        await expect.poll(findDialogContent).not.toBeNull()
        const footer = Array.from(findDialogContent()!.querySelectorAll('button'))
            .find(button => button.textContent === '确定')!
        await userEvent.click(footer)
        await expect(imperative.promise).resolves.toEqual({ action: 'confirm' })
        expect(beforeClose).toHaveBeenCalledTimes(1)
        expect(onCancel).toHaveBeenCalledTimes(1)
    })

    it('observes and moves the actual content and stops a gesture when it unmounts', async () => {
        await useDesktopViewport()
        const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
        onTestFinished(() => { observe.mockRestore() })
        const { trigger } = mountEnhanced({ geometry: true })
        await userEvent.click(trigger)
        const content = await renderedContent()
        expect(observe.mock.calls.map(([target]) => target)).toContain(content)

        const before = content.getBoundingClientRect()
        expect(before.x + before.width / 2).toBeCloseTo(window.innerWidth / 2)
        expect(before.y + before.height / 2).toBeCloseTo(window.innerHeight / 2)
        pointer('pointerdown', content.querySelector('#geometry-handle')!, before.x, before.y)
        pointer('pointermove', document, before.x + 40, before.y + 30)
        pointer('pointerup', document, before.x + 40, before.y + 30)
        await nextTick()
        const moved = content.getBoundingClientRect()
        expect(moved.x - before.x).toBeCloseTo(40)
        expect(moved.y - before.y).toBeCloseTo(30)

        pointer('pointerdown', content.querySelector('.cursor-se-resize')!, moved.right, moved.bottom)
        pointer('pointermove', document, moved.right + 40, moved.bottom + 30)
        await nextTick()
        expect(content.getBoundingClientRect().width).toBeCloseTo(moved.width + 40)
        expect(content.getBoundingClientRect().height).toBeCloseTo(moved.height + 30)

        await dismiss.Escape()
        await expect.poll(findDialogContent).toBeNull()
        await userEvent.click(trigger)
        const reopened = findDialogContent()!
        await expect.poll(() => observe.mock.calls.map(([target]) => target)).toContain(reopened)
        const reopenedSize = reopened.style.width
        pointer('pointermove', document, moved.right - 80, moved.bottom - 60)
        await nextTick()
        expect(reopened).not.toBe(content)
        expect(reopened.style.width).toBe(reopenedSize)
    })

    it('保留挂载的面板关闭后终止拖动，重新打开时仅接受新手势', async () => {
        await useDesktopViewport()
        const { trigger, open } = mountEnhanced({ geometry: true, forceMount: true, controlled: true })
        await userEvent.click(trigger)
        const panel = await renderedContent()
        const handle = panel.querySelector('#geometry-handle')!
        const { left, top, width } = handle.getBoundingClientRect()
        pointer('pointerdown', handle, left, top)
        pointer('pointermove', document, left + width, top)
        await nextTick()
        const moved = panel.getBoundingClientRect().left
        open.value = false
        await nextTick()
        open.value = true
        await nextTick()
        expect(await renderedContent()).toBe(panel)
        pointer('pointermove', document, left, top)
        await nextTick()
        expect(panel.getBoundingClientRect().left).toBeCloseTo(moved)
        pointer('pointerdown', handle, left + width, top)
        pointer('pointermove', document, left, top)
        pointer('pointerup', document, left, top)
        await nextTick()
        expect(panel.getBoundingClientRect().left).toBeCloseTo(moved - width)
    })

    it.each(['移动', '缩放'])('%s时只跟踪发起操作的指针，失焦后保留最终位置', async operation => {
        await useDesktopViewport()
        const { trigger } = mountEnhanced({ geometry: true })
        await userEvent.click(trigger)
        const panel = await renderedContent()
        const drag = panel.querySelector('#geometry-handle')!
        const resize = panel.querySelector('.cursor-se-resize')!
        const primary = operation === '移动' ? drag : resize
        const other = primary === drag ? resize : drag
        const delta = drag.getBoundingClientRect().width
        const start = panel.getBoundingClientRect()
        const measure = () => {
            const rect = panel.getBoundingClientRect()
            return [rect.left, rect.top, rect.width, rect.height]
        }
        function fire(target: EventTarget, type: string, primaryContact: boolean, offset: number) {
            target.dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerType: 'touch', pointerId: primaryContact ? 1 : 2,
                isPrimary: primaryContact, buttons: 1, clientX: start.left + offset, clientY: start.top,
            }))
        }
        fire(primary, 'pointerdown', true, 0)
        fire(document, 'pointermove', true, delta)
        await nextTick()
        const moved = measure()
        if (operation === '移动') expect(moved[0]).toBeCloseTo(start.left + delta)
        else expect(moved[2]).toBeCloseTo(start.width + delta)
        fire(other, 'pointerdown', false, 0)
        fire(document, 'pointermove', false, -delta)
        fire(document, 'pointercancel', false, -delta)
        await nextTick()
        expect(measure()).toEqual(moved)
        fire(document, 'pointermove', true, 0)
        await nextTick()
        const returned = measure()
        expect(returned).not.toEqual(moved)
        window.dispatchEvent(new Event('blur'))
        fire(document, 'pointermove', true, delta)
        await nextTick()
        expect(measure()).toEqual(returned)
    })

    it('四角都有可见的缩放标记和独立热区，关闭按钮边缘可以点击', async () => {
        await useDesktopViewport()
        const { trigger } = mountEnhanced({ geometry: true })
        await userEvent.click(trigger)
        const panel = await renderedContent()
        for (const corner of ['se', 'sw', 'ne', 'nw']) {
            const target = panel.querySelector<HTMLElement>(`.cursor-${corner}-resize`)!
            const { x, y, width, height } = target.getBoundingClientRect()
            expect(width).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
            expect(height).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
            expect(document.elementFromPoint(x + width / 2, y + height / 2)).toBe(target)
            expect(getComputedStyle(target, '::after').content).not.toBe('none')
        }
        const close = panel.querySelector('button')!
        const { right, top } = close.getBoundingClientRect()
        const corner = panel.querySelector('.cursor-ne-resize')!.getBoundingClientRect()
        expect(corner.bottom).toBeLessThanOrEqual(top)
        const border = Number.parseFloat(getComputedStyle(close).borderWidth)
        const edge = { x: right - border, y: top + border }
        const hitsClose = () => close.contains(document.elementFromPoint(edge.x, edge.y))
        const settle = () => Promise.all(close.getAnimations({ subtree: true }).map(animation => animation.finished))
        expect(hitsClose()).toBe(true)
        await userEvent.hover(document.documentElement, { force: true, position: { ...edge } })
        await settle()
        expect(close.matches(':hover')).toBe(true)
        expect(hitsClose()).toBe(true)
        await commands.pressPrimaryPointer()
        try {
            expect(close.matches(':active')).toBe(true)
            await settle()
            expect(hitsClose()).toBe(true)
        } finally {
            await commands.releasePrimaryPointer()
        }
        await expect.poll(findDialogContent).toBeNull()
    })

    it.each([true, false])('缩放面板滚动时为正文和焦点环留出空间，关闭按钮显示为 %s', async showCloseButton => {
        const viewport = { width: 320, height: 410 }
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(viewport.width, viewport.height)
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, { defaultOpen: true }, () => [
                h(DialogEnhanced, { resizable: true, showCloseButton }, () => [
                    h(DialogTitle, {}, () => '编辑资料'),
                    h(DialogDescription, {}, () => '保存后更新个人资料。'),
                    h('p', { id: 'profile-description', style: { minHeight: `${viewport.height}px` } }, '个人简介'),
                    h(Button, { id: 'profile-save', class: 'w-full' }, () => '保存'),
                ]),
            ]),
        }))
        const panel = await renderedContent()
        const save = panel.querySelector<HTMLElement>('#profile-save')!
        const area = save.parentElement!
        const close = panel.querySelector<HTMLElement>('button:not(#profile-save)')
        const body = panel.querySelector<HTMLElement>('#profile-description')!
        area.scrollTop = area.scrollHeight
        save.focus()
        await nextTick()
        const buttonBox = save.getBoundingClientRect()
        const bounds = area.getBoundingClientRect()
        // 原生滚动条可能占据一侧空间，焦点环只能使用滚动视口内的留白。
        const viewportLeft = bounds.left + area.clientLeft
        const viewportRight = viewportLeft + area.clientWidth
        const viewportBottom = bounds.top + area.clientTop + area.clientHeight
        const focusSpace = Number.parseFloat(getComputedStyle(area).scrollPaddingBottom)
        expect(focusSpace).toBeGreaterThan(0)
        expect(buttonBox.left - viewportLeft).toBeGreaterThanOrEqual(focusSpace)
        expect(viewportRight - buttonBox.right).toBeGreaterThanOrEqual(focusSpace)
        expect(viewportBottom - buttonBox.bottom).toBeGreaterThanOrEqual(focusSpace)
        if (showCloseButton) {
            expect(body.getBoundingClientRect().right).toBeLessThan(close!.getBoundingClientRect().left)
        } else {
            expect(close).toBeNull()
            const box = panel.getBoundingClientRect()
            expect(bounds.left - box.left).toBeCloseTo(box.right - bounds.right)
            expect(buttonBox.left - viewportLeft).toBeCloseTo(viewportRight - buttonBox.right)
        }
    })

    it('keeps long content and the resize and close controls reachable in a short viewport', async () => {
        const viewport = { width: 390, height: 460 }
        const longContentHeight = viewport.height * 3
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(viewport.width, viewport.height)
        const onSave = vi.fn()
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, {}, () => [
                h(DialogTrigger, {}, () => '打开长表单'),
                h(DialogEnhanced, { resizable: true }, () => [
                    h(DialogTitle, {}, () => '长表单'),
                    h(DialogDescription, {}, () => '填写后保存'),
                    h('div', { style: { height: `${longContentHeight}px` } }),
                    h(Button, { id: 'long-dialog-save', onClick: onSave }, () => '保存'),
                ]),
            ]),
        }))
        await userEvent.click(mounted.element.querySelector('button')!)
        const content = await renderedContent()
        const closeButton = content.querySelector<HTMLButtonElement>('button:not(#long-dialog-save)')!
        const saveButton = content.querySelector<HTMLButtonElement>('#long-dialog-save')!
        const initial = content.getBoundingClientRect()
        expect(initial.top).toBeGreaterThanOrEqual(0)
        expect(initial.bottom).toBeLessThanOrEqual(viewport.height)
        await resize(content, 'se', 0, -48)
        expect(content.getBoundingClientRect().height).toBeCloseTo(initial.height - 48)
        await userEvent.click(saveButton)
        expect(onSave).toHaveBeenCalledTimes(1)
        expect(saveButton.getBoundingClientRect().bottom).toBeLessThanOrEqual(content.getBoundingClientRect().bottom)
        await userEvent.click(closeButton)
        await expect.poll(findDialogContent).toBeNull()
    })

    it('allows touch scrolling in long content outside the independent drag handle', async () => {
        await useDesktopViewport()
        const open = ref(false)
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, {
                open: open.value, 'onUpdate:open': value => { open.value = value },
            }, () => [
                h(DialogTrigger, {}, () => '打开长内容'),
                h(DialogEnhanced, { draggable: true, dragHandle: '#touch-drag-handle' }, () => [
                    h(DialogTitle, {}, () => h('span', { id: 'touch-drag-handle' }, '拖动')),
                    h(DialogDescription, {}, () => '正文滚动'),
                    h('div', { style: { height: '160dvh' } }),
                ]),
            ]),
        }))
        await userEvent.click(mounted.element.querySelector('button')!)
        const content = await renderedContent()
        const handle = content.querySelector<HTMLElement>('#touch-drag-handle')!
        expect(content.scrollHeight).toBeGreaterThan(content.clientHeight)
        expect(getComputedStyle(content).cursor).not.toBe('move')
        expect(getComputedStyle(handle).cursor).toBe('move')
        expect(getComputedStyle(content).touchAction).toBe('auto')
        expect(getComputedStyle(handle).touchAction).toBe('none')
        const before = content.getBoundingClientRect()
        pointer('pointerdown', handle, before.x, before.y)
        pointer('pointermove', document, before.x + 40, before.y)
        pointer('pointerup', document, before.x + 40, before.y)
        await nextTick()
        expect(content.getBoundingClientRect().left).toBeCloseTo(before.left + 40)
    })

    it.each([
        { draggable: false, geometry: false },
        { draggable: true, geometry: false },
        { draggable: false, geometry: true },
        { draggable: true, geometry: true },
    ])('窄屏初始宽度为侧边和硬阴影留出空间，拖动 $draggable，缩放 $geometry', async options => {
        await useDesktopViewport()
        const phoneWidth = 390
        const { trigger } = mountEnhanced({ controlled: true, ...options })
        await userEvent.click(trigger)
        const content = await renderedContent()
        expect(content.getBoundingClientRect().width).toBeGreaterThan(phoneWidth)

        await page.viewport(phoneWidth, desktopViewport.height)
        const gap = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
        const mobileRect = content.getBoundingClientRect()
        expect(mobileRect.left).toBeCloseTo(gap)
        expect(window.innerWidth - mobileRect.right).toBeCloseTo(gap)
        expect(content.style.width).toBe('')
    })

    function insideViewport(panel: HTMLElement) {
        const { left, top, right, bottom } = panel.getBoundingClientRect()
        return left >= 0 && top >= 0 && right <= window.innerWidth && bottom <= window.innerHeight
    }

    it('调整窗口时约束对话框，放大后恢复用户设置的尺寸和位置', async () => {
        await useDesktopViewport()
        const { trigger } = mountEnhanced({ geometry: true })
        await userEvent.click(trigger)
        const content = await renderedContent()
        const start = content.getBoundingClientRect()
        await resize(content, 'se', start.width / 3, start.height)
        const desktop = content.getBoundingClientRect()
        expect(desktop.width).toBeGreaterThan(start.width)
        const phone = { width: 350, height: 290 }
        await page.viewport(phone.width, phone.height)
        await expect.poll(() => insideViewport(content)).toBe(true)
        const close = content.querySelector('button')!
        expect(insideViewport(close)).toBe(true)
        await page.viewport(desktopViewport.width, desktopViewport.height)
        await expect.poll(() => content.getBoundingClientRect().width).toBeCloseTo(desktop.width)
        const restored = content.getBoundingClientRect()
        expect(restored.height).toBeCloseTo(desktop.height)
        expect(restored.left).toBeCloseTo(desktop.left)
        expect(restored.top).toBeCloseTo(desktop.top)
        await userEvent.click(close)
        await expect.element(page.getByRole('button', { name: '打开对话框' })).toHaveFocus()
    })

    it('初始偏移和内容增高后标题与关闭入口仍在视口内', async () => {
        await useDesktopViewport()
        const { trigger } = mountEnhanced({
            draggable: true,
            initialPosition: { x: desktopViewport.width, y: -desktopViewport.height },
        })
        await userEvent.click(trigger)
        const content = await renderedContent()
        await expect.poll(() => insideViewport(content)).toBe(true)
        const before = content.getBoundingClientRect()
        const handle = content.querySelector<HTMLElement>('#geometry-handle')!
        const distance = handle.offsetWidth
        pointer('pointerdown', handle, before.left, before.top)
        pointer('pointermove', document, before.left - distance, before.top)
        pointer('pointerup', document, before.left - distance, before.top)
        await nextTick()
        expect(content.getBoundingClientRect().left).toBeCloseTo(before.left - distance)
        content.style.height = `${desktopViewport.height / 2}px`
        await expect.poll(() => insideViewport(content)).toBe(true)
        expect(insideViewport(handle)).toBe(true)
        await userEvent.click(content.querySelector('button')!)
        await expect.poll(findDialogContent).toBeNull()
    })

    it('keeps the opposite corner fixed for resize-only dialogs, including at the viewport edge', async () => {
        await useDesktopViewport()
        const initialPosition = { x: 70, y: 20 }
        const { trigger } = mountEnhanced({ geometry: true, draggable: false, initialPosition })
        await userEvent.click(trigger)
        const content = await renderedContent()
        const initial = content.getBoundingClientRect()
        expect(initial.left + initial.width / 2).toBeCloseTo(window.innerWidth / 2 + initialPosition.x)
        expect(initial.top + initial.height / 2).toBeCloseTo(window.innerHeight / 2 + initialPosition.y)

        for (const corner of ['se', 'sw', 'ne', 'nw']) {
            const east = corner.endsWith('e')
            const south = corner.startsWith('s')
            const before = content.getBoundingClientRect()
            await resize(content, corner, east ? 30 : -30, south ? 20 : -20)
            const after = content.getBoundingClientRect()
            expect(after.width).toBeCloseTo(before.width + 30)
            expect(after.height).toBeCloseTo(before.height + 20)
            expect(east ? after.left : after.right).toBeCloseTo(east ? before.left : before.right)
            expect(south ? after.top : after.bottom).toBeCloseTo(south ? before.top : before.bottom)
        }

        const beforeEdge = content.getBoundingClientRect()
        await resize(content, 'se', window.innerWidth, window.innerHeight)
        const atEdge = content.getBoundingClientRect()
        expect(atEdge.left).toBeCloseTo(beforeEdge.left)
        expect(atEdge.top).toBeCloseTo(beforeEdge.top)
        expect(atEdge.right).toBeCloseTo(window.innerWidth)
        expect(atEdge.bottom).toBeCloseTo(window.innerHeight)
    })

    it('uses the imperative size preset until the user resizes within maxWidth', async () => {
        await useDesktopViewport()
        const maxWidth = 620
        imperative = showDialog({ title: '标题', description: '内容说明', size: 'lg', resizable: true, maxWidth, class: 'h-48' })
        const content = await renderedContent()
        const initial = content.getBoundingClientRect()
        expect(getComputedStyle(content).maxWidth).toBe(`${initial.width}px`)
        expect(initial.width).toBeLessThan(maxWidth)
        await resize(content, 'se', 180, 30)
        expect(content.getBoundingClientRect().width).toBeCloseTo(maxWidth)
    })

    it('positions the imperative full preset at the viewport origin', async () => {
        await useDesktopViewport()
        imperative = showDialog({ title: '标题', description: '内容说明', size: 'full', resizable: true })
        const content = await renderedContent()
        const rect = content.getBoundingClientRect()
        expect(rect.left).toBeCloseTo(0)
        expect(rect.top).toBeCloseTo(0)
        expect(rect.width).toBeCloseTo(window.innerWidth)
        expect(rect.height).toBeCloseTo(window.innerHeight)
    })
})
