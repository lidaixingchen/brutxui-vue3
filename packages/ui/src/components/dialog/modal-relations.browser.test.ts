import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { AlertDialogRoot, AlertDialogTrigger, DialogRoot, DialogTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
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

const dialog = { Root: DialogRoot, Trigger: DialogTrigger, Title: DialogTitle, Description: DialogDescription }
const variants = [
    { ...dialog, name: 'Dialog', Content: DialogContent },
    { ...dialog, name: 'DialogEnhanced', Content: DialogEnhanced },
    { name: 'Sheet', Root: DialogRoot, Trigger: DialogTrigger, Content: SheetContent, Title: SheetTitle, Description: SheetDescription },
    { name: 'AlertDialog', Root: AlertDialogRoot, Trigger: AlertDialogTrigger, Content: AlertDialogContent, Title: AlertDialogTitle, Description: AlertDialogDescription },
]

let mounted: ReturnType<typeof mount> | undefined
afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function renderPanel({ Root, Trigger, Title, Description, Content }: typeof variants[number], manual = false) {
    const suffix = ref('profile')
    const details = ref(true)
    const owner = 'editor'
    const name = 'editor-name'
    const info = 'editor-info'
    mounted = mount(defineComponent(() => () => h(Root, null, () => [
        h(Trigger, manual ? { 'aria-controls': owner } : {}, () => '打开'),
        h(Content, {
            id: `panel-${suffix.value}`,
            ...(manual && { 'aria-labelledby': name, 'aria-describedby': info }),
        }, () => [
            h(Title, { id: `heading-${suffix.value}` }, () => '个人设置'),
            details.value ? h(Description, { id: `details-${suffix.value}` }, () => '选择可见范围') : null,
            manual ? h('section', { id: owner }, [
                h('span', { id: name }, '编辑'),
                h('span', { id: info }, '选择一项'),
            ]) : null,
            Content === AlertDialogContent ? h(AlertDialogCancel, null, () => '取消') : null,
        ]),
    ])))
    const trigger = mounted.element.querySelector<HTMLElement>('[aria-haspopup="dialog"]')!

    async function check() {
        await expect.poll(() => {
            const panel = document.getElementById(`panel-${suffix.value}`)
            return [
                trigger.getAttribute('aria-controls'),
                panel?.getAttribute('aria-labelledby'),
                panel?.getAttribute('aria-describedby'),
            ]
        }).toEqual(manual
            ? [owner, name, info]
            : [`panel-${suffix.value}`, `heading-${suffix.value}`, details.value ? `details-${suffix.value}` : null])
    }

    return { trigger, suffix, details, check }
}

describe.each(variants)('$name 面板关联', variant => {
    it('触发器、标题和说明引用当前元素，重新打开后仍同步', async () => {
        const { trigger, suffix, details, check } = renderPanel(variant)
        await userEvent.click(trigger)
        await check()
        suffix.value = 'privacy'
        await check()
        details.value = false
        await check()
        details.value = true
        await check()
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(trigger)
        expect(trigger.getAttribute('aria-controls')).toBeNull()
        await userEvent.click(trigger)
        await check()
    })

    it.each([false, true])('编程打开保留面板关联，轻触打开后回到入口，编辑器关联其他面板为 %s', async related => {
        const { Root, Trigger, Title, Description, Content } = variant
        const open = ref(false)
        const panelId = 'profile-panel'
        mounted = mount(defineComponent(() => () => h('div', [
            h(Button, {
                'data-editor': '',
                ...(related && { 'aria-haspopup': 'dialog' as const, 'aria-expanded': true, 'aria-controls': 'editor-panel' }),
            }, () => '编辑'),
            related ? h('section', { id: 'editor-panel' }, '编辑器') : null,
            h(Root, {
                open: open.value,
                'onUpdate:open': (value: boolean) => { open.value = value },
            }, () => [
                h(Trigger, { id: 'profile-entry' }, () => '打开'),
                h(Content, { id: panelId }, () => [
                    h(Title, null, () => '个人设置'),
                    h(Description, null, () => '编辑设置'),
                    Content === AlertDialogContent ? h(AlertDialogCancel, null, () => '取消') : null,
                ]),
            ]),
        ])))
        const editor = mounted.element.querySelector<HTMLElement>('[data-editor]')!
        const trigger = mounted.element.querySelector<HTMLElement>('#profile-entry')!
        const panelHasFocus = () => document.getElementById(panelId)?.contains(document.activeElement)

        editor.focus()
        open.value = true
        await expect.poll(panelHasFocus).toBe(true)
        expect(trigger.getAttribute('aria-controls')).toBe(panelId)
        expect(editor.getAttribute('aria-controls')).toBe(related ? 'editor-panel' : null)
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(editor)

        editor.blur()
        trigger.click()
        await expect.poll(panelHasFocus).toBe(true)
        expect(trigger.getAttribute('aria-controls')).toBe(panelId)
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(trigger)
    })

    it('插槽更换按钮后，当前入口接管面板关联和关闭焦点', async () => {
        const { Root, Trigger, Title, Description, Content } = variant
        const mode = ref('edit')
        const panelId = 'current-settings'
        mounted = mount(defineComponent(() => () => h(Root, null, () => [
            mode.value === 'view' ? h(Button, {
                'aria-haspopup': 'dialog',
                'aria-expanded': true,
                'aria-controls': 'help-panel',
            }, () => '查看帮助') : null,
            h(Trigger, { asChild: true }, () => h(Button, { key: mode.value, 'data-settings-trigger': '' }, () => '打开设置')),
            h(Content, { id: panelId }, () => [
                h(Title, null, () => '设置'),
                h(Description, null, () => '编辑设置'),
                Content === AlertDialogContent ? h(AlertDialogCancel, null, () => '取消') : null,
            ]),
        ])))
        const trigger = () => mounted!.element.querySelector<HTMLElement>('[data-settings-trigger]')!
        const first = trigger()
        await userEvent.click(first)
        await expect.poll(() => first.getAttribute('aria-controls')).toBe(panelId)
        mode.value = 'view'
        await expect.poll(() => trigger() !== first && trigger().getAttribute('aria-controls')).toBe(panelId)
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(trigger())
        expect(trigger().getAttribute('aria-controls')).toBeNull()
    })

    it('单独卸载内容时释放自动关联，重新挂载时恢复', async () => {
        const { Root, Trigger, Title, Description, Content } = variant
        const present = ref(true)
        mounted = mount(defineComponent(() => () => h(Root, { open: true }, () => [
            h(Trigger, null, () => '打开设置'),
            present.value ? h(Content, null, () => [
                h(Title, null, () => '设置'),
                h(Description, null, () => '编辑设置'),
                Content === AlertDialogContent ? h(AlertDialogCancel, null, () => '取消') : null,
            ]) : null,
        ])))
        const trigger = mounted.element.querySelector<HTMLElement>('[aria-haspopup="dialog"]')!
        const target = () => document.getElementById(trigger.getAttribute('aria-controls') ?? '')
        await expect.poll(target).not.toBeNull()
        present.value = false
        await expect.poll(() => trigger.getAttribute('aria-controls')).toBeNull()
        present.value = true
        await expect.poll(target).not.toBeNull()
    })

    it('保留调用方指定的关联', async () => {
        const { trigger, suffix, details, check } = renderPanel(variant, true)
        await userEvent.click(trigger)
        await check()
        suffix.value = 'privacy'
        details.value = false
        await check()
    })
})
