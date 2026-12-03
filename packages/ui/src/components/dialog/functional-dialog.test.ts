import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createApp, defineComponent, inject, nextTick, h, type FunctionalComponent, type PropType } from 'vue'
import { destroyAllOverlays } from '@/lib/render-imperative'
import { showDialog, type DialogResult } from './functional'

describe('Functional Dialog APIs (showDialog)', () => {
    beforeEach(() => {
        document.body.innerHTML = ''
        vi.useFakeTimers()
    })

    afterEach(() => {
        destroyAllOverlays()
        document.body.innerHTML = ''
        vi.useRealTimers()
    })

    it('renders and mounts dialog elements in body with structured outcome', async () => {
        const { close, promise } = showDialog({
            title: 'Functional Title',
            description: 'Functional Description',
            content: 'Functional Content Message',
            showCloseButton: true,
        })

        await nextTick()

        // Verify title, description and content are in document body
        expect(document.body.innerHTML).toContain('Functional Title')
        expect(document.body.innerHTML).toContain('Functional Description')
        expect(document.body.innerHTML).toContain('Functional Content Message')

        close()
        await nextTick()
        vi.advanceTimersByTime(300)
        const outcome = await promise

        expect(outcome).toEqual({ action: 'close' })
        // Verify element is destroyed and removed from body
        expect(document.body.querySelector('.brutx-dialog')).toBeNull()
    })

    it('resolves structured outcome with custom data when confirmed', async () => {
        const { close, promise } = showDialog<{ id: number }>({
            title: 'Confirm Dialog',
            content: 'Testing confirm data payload',
        })

        await nextTick()
        close({ action: 'confirm', data: { id: 42 } })
        await nextTick()
        vi.advanceTimersByTime(300)

        const outcome = await promise
        expect(outcome).toEqual({ action: 'confirm', data: { id: 42 } })
    })

    it('supports rendering functions/components as content and footer with close context', async () => {
        const { promise } = showDialog({
            title: 'Title',
            content: () => h('div', { class: 'custom-content' }, 'Rendered Content'),
            footer: ({ close }: { close: (result?: DialogResult) => void }) =>
                h(
                    'button',
                    {
                        class: 'confirm-test-btn',
                        onClick: () => close({ action: 'confirm' }),
                    },
                    'Custom Confirm'
                ),
        })

        await nextTick()

        expect(document.body.innerHTML).toContain('Rendered Content')
        const btn = document.body.querySelector('.confirm-test-btn') as HTMLButtonElement
        expect(btn).not.toBeNull()

        btn.click()
        await nextTick()
        vi.advanceTimersByTime(300)

        const outcome = await promise
        expect(outcome).toEqual({ action: 'confirm' })
    })

    it('为直接传入的函数组件解析 props、attrs 和组件注入', async () => {
        interface FooterProps {
            label?: string
            close: (result?: DialogResult<number>) => void
        }
        const identity = Symbol('identity')
        const app = createApp({ render: () => null }).provide(identity, 'App value')
        app.mount(document.createElement('div'))
        const fallbackContext = { attrs: { fallback: true }, emit: () => {}, slots: {} }
        const Content: FunctionalComponent<{ label?: string }> = ({ label }, context = fallbackContext) =>
            h('output', `${label} / ${inject(identity)} / ${Object.keys(context.attrs).length}`)
        Content.props = { label: { type: String, default: 'Body' } }
        const Footer: FunctionalComponent<FooterProps> = ({ close, label }, { attrs }) =>
            h('button', { onClick: () => close({ action: 'confirm', data: 42 }) },
                `${label} / ${Object.keys(attrs).length}`)
        const footerProps: FunctionalComponent<FooterProps>['props'] = {
            close: { type: Function as PropType<FooterProps['close']>, required: true },
            label: { type: String, default: 'Confirm' },
        }
        Object.defineProperty(Footer, 'props', { value: footerProps })

        try {
            const instance = showDialog<number>({
                title: 'Functional components', description: 'Renderer context',
                content: Content, footer: Footer, appContext: app._context,
            })
            await nextTick()
            expect(document.querySelector('output')?.textContent).toBe('Body / App value / 0')
            const button = Array.from(document.querySelectorAll('button'))
                .find(element => element.textContent === 'Confirm / 0')
            expect(button).toBeDefined()
            button?.click()
            await expect(instance.promise).resolves.toEqual({ action: 'confirm', data: 42 })
        } finally {
            app.unmount()
        }
    })

    it('渲染工厂返回的组件和字符串，并向带默认参数的页脚工厂传入 close', async () => {
        const Content = defineComponent(() => () => h('output', 'Stateful body'))
        const fallbackClose = vi.fn()
        const instance = showDialog({
            title: 'Slot factories', description: 'Rendered values',
            content: () => Content,
            footer: ({ close }: { close: (result?: DialogResult) => void } = { close: fallbackClose }) =>
                h('button', { onClick: () => close() }, 'Close from footer'),
        })
        await nextTick()
        expect(document.querySelector('output')?.textContent).toBe('Stateful body')
        const button = Array.from(document.querySelectorAll('button'))
            .find(element => element.textContent === 'Close from footer')
        expect(button).toBeDefined()
        button?.click()
        await expect(instance.promise).resolves.toEqual({ action: 'close' })
        expect(fallbackClose).not.toHaveBeenCalled()
        await nextTick()
        vi.advanceTimersByTime(300)

        const text = showDialog({
            title: 'Text factory', description: 'Rendered values',
            content: () => 'Body string', footer: () => 'Footer string',
        })
        await nextTick()
        expect(Array.from(document.querySelectorAll('.text-sm.font-medium.leading-relaxed'), element => element.textContent))
            .toEqual(['Body string', 'Footer string'])
        text.destroy()
    })

    it('handles onCancel callback only when action is cancel', async () => {
        const onCancel = vi.fn()
        const { close, destroy, promise } = showDialog({
            title: 'Cancel Callback Test',
            content: 'Testing cancel hook',
            onCancel,
        })

        await nextTick()
        close({ action: 'cancel' })
        close({ action: 'cancel' })
        destroy({ action: 'cancel' })
        await nextTick()

        await expect(promise).resolves.toEqual({ action: 'cancel' })
        expect(onCancel).toHaveBeenCalledTimes(1)
    })

    it('does not trigger onCancel callback when confirmed or closed with default action', async () => {
        const onCancel = vi.fn()
        const { close, promise } = showDialog({
            title: 'Confirm No Cancel Test',
            content: 'Testing cancel hook on confirm',
            onCancel,
        })

        await nextTick()
        close({ action: 'confirm' })
        await nextTick()
        vi.advanceTimersByTime(300)

        const outcome = await promise
        expect(outcome).toEqual({ action: 'confirm' })
        expect(onCancel).not.toHaveBeenCalled()
    })

    it('resolves to action: close when footer close is called with no arguments', async () => {
        const { promise } = showDialog({
            title: 'Footer No-Arg Close',
            footer: ({ close }: { close: (result?: DialogResult) => void }) =>
                h(
                    'button',
                    {
                        class: 'default-close-btn',
                        onClick: () => close(),
                    },
                    'Default Close'
                ),
        })

        await nextTick()
        const btn = document.body.querySelector('.default-close-btn') as HTMLButtonElement
        expect(btn).not.toBeNull()
        btn.click()
        await nextTick()
        vi.advanceTimersByTime(300)

        const outcome = await promise
        expect(outcome).toEqual({ action: 'close' })
    })
})
