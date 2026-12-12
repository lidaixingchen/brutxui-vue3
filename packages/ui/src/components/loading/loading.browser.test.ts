import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import '../../../dist/styles.css'
import { DialogRoot, DialogTrigger } from 'reka-ui'
import DialogContent from '../dialog/DialogContent.vue'
import DialogDescription from '../dialog/DialogDescription.vue'
import DialogTitle from '../dialog/DialogTitle.vue'
import { mount } from '@/test/browser-mount'
import { vLoading } from '@/directives/loading'
import Loading from './Loading.vue'

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

describe('Loading', () => {
    it.each(['local', 'directive', 'fullscreen'] as const)('isolates %s loading and restores the invoking focus', async (mode) => {
        const loading = ref(false)
        const save = vi.fn(() => { loading.value = true })
        const outsideAction = vi.fn()
        mounted = mount(defineComponent({
            setup: () => () => {
                const content = h('button', { id: 'loading-save', onClick: save }, '保存')
                return h('div', [
                    mode === 'local'
                        ? h(Loading, { loading: loading.value }, () => content)
                        : mode === 'directive'
                            ? withDirectives(h('div', {}, [content]), [[vLoading, loading.value]])
                            : h('div', [content, h(Loading, { fullscreen: true, loading: loading.value })]),
                    h('button', { id: 'loading-outside', onClick: outsideAction }, '其他操作'),
                ])
            },
        }))

        const saveButton = mounted.element.querySelector<HTMLButtonElement>('#loading-save')!
        const outside = mounted.element.querySelector<HTMLButtonElement>('#loading-outside')!
        await userEvent.click(saveButton)
        await nextTick()
        if (mode === 'fullscreen') {
            outside.focus()
            expect(document.activeElement).not.toBe(outside)
        }
        await userEvent.keyboard('{Enter} ')
        expect(save).toHaveBeenCalledTimes(1)
        expect(outsideAction).not.toHaveBeenCalled()

        loading.value = false
        await expect.poll(() => document.activeElement).toBe(saveButton)
        await userEvent.keyboard('{Enter}')
        expect(save).toHaveBeenCalledTimes(2)
        if (mode !== 'fullscreen') {
            outside.focus()
            await userEvent.keyboard('{Enter}')
            expect(outsideAction).toHaveBeenCalledTimes(1)
            loading.value = false
            await nextTick()
            expect(document.activeElement).toBe(outside)
        }
    })

    it('blocks keyboard and pointer activation when the directive host is a button', async () => {
        const loading = ref(false)
        const runAction = vi.fn(() => { loading.value = true })
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                withDirectives(h('button', { onClick: runAction }, '提交'), [[vLoading, loading.value]]),
            ]),
        }))
        const host = mounted.element.querySelector<HTMLButtonElement>('button')!
        await userEvent.click(host)
        expect(host.tabIndex).toBe(-1)
        await userEvent.click(host)
        await userEvent.keyboard('{Enter} ')
        expect(runAction).toHaveBeenCalledTimes(1)
        loading.value = false
        await expect.poll(() => document.activeElement).toBe(host)
        expect(host.hasAttribute('tabindex')).toBe(false)
    })

    it('keeps the underlying dialog open when Escape is pressed during fullscreen loading', async () => {
        const loading = ref(false)
        const open = ref(false)
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, {
                open: open.value, 'onUpdate:open': value => { open.value = value },
            }, () => [
                h(DialogTrigger, { id: 'loading-dialog-open' }, () => '打开对话框'),
                h(DialogContent, {}, () => [
                    h(DialogTitle, {}, () => '设置'),
                    h(DialogDescription, {}, () => '设置说明'),
                    h('button', { id: 'loading-dialog-save', onClick: () => { loading.value = true } }, '保存'),
                    h(Loading, { fullscreen: true, loading: loading.value }),
                ]),
            ]),
        }))
        await userEvent.click(document.getElementById('loading-dialog-open')!)
        const save = document.getElementById('loading-dialog-save')!
        await userEvent.click(save)
        await userEvent.keyboard('{Escape}')
        expect(open.value).toBe(true)
        loading.value = false
        await expect.poll(() => document.activeElement).toBe(save)
        await userEvent.keyboard('{Escape}')
        expect(open.value).toBe(false)
    })

    it.each(['first', 'second'] as const)('keeps the page isolated when the %s fullscreen mask closes', async (dismissFirst) => {
        const first = ref(false)
        const second = ref(false)
        mounted = mount(defineComponent({
            setup: () => () => h('main', [
                h('button', { id: 'open-loading', onClick: () => { first.value = true } }, '加载'),
                h('div', { inert: true, id: 'existing-inert' }),
                h(Loading, { loading: first.value, fullscreen: true }, () => h('button', { id: 'first-control' }, '第一个遮罩操作')),
                h(Loading, { loading: second.value, fullscreen: true }, () => h('button', { id: 'second-control' }, '第二个遮罩操作')),
            ]),
        }))
        const opener = mounted.element.querySelector<HTMLButtonElement>('#open-loading')!
        await userEvent.click(opener)
        const firstControl = mounted.element.querySelector<HTMLElement>('#first-control')!
        firstControl.focus()
        expect(document.activeElement).toBe(firstControl)
        second.value = true
        await nextTick()
        const secondControl = mounted.element.querySelector<HTMLElement>('#second-control')!
        secondControl.focus()
        expect(document.activeElement).toBe(secondControl)
        if (dismissFirst === 'first') first.value = false
        else second.value = false
        await nextTick()
        opener.focus()
        expect(document.activeElement).toBe(dismissFirst === 'first' ? secondControl : firstControl)
        if (dismissFirst === 'first') second.value = false
        else first.value = false
        await expect.poll(() => document.activeElement).toBe(opener)
        expect(mounted.element.querySelector<HTMLElement>('#existing-inert')?.inert).toBe(true)
    })
})
