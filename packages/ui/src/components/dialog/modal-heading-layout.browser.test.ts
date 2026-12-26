import { afterEach, describe, expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { DialogRoot } from 'reka-ui'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import SheetContent from '../sheet/SheetContent.vue'
import SheetDescription from '../sheet/SheetDescription.vue'
import SheetFooter from '../sheet/SheetFooter.vue'
import SheetHeader from '../sheet/SheetHeader.vue'
import SheetTitle from '../sheet/SheetTitle.vue'
import DialogContent from './DialogContent.vue'
import DialogDescription from './DialogDescription.vue'
import DialogFooter from './DialogFooter.vue'
import DialogHeader from './DialogHeader.vue'
import DialogTitle from './DialogTitle.vue'

const NARROW_VIEWPORT = { width: 320, height: 652 }
const WIDE_VIEWPORT = { width: 1080, height: 760 }
const LONG_TITLE = '个人资料与账户设置 · Account settings and notifications'
const LONG_DESCRIPTION = 'BrutxMetaConfigurationOptions'.repeat(3)

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function expectClearText(text: Element, close: DOMRect) {
    const range = document.createRange()
    range.selectNodeContents(text)
    for (const line of range.getClientRects()) {
        const x = Math.min(line.right, close.right) - Math.max(line.left, close.left)
        const y = Math.min(line.bottom, close.bottom) - Math.max(line.top, close.top)
        expect(Math.min(x, y)).toBeLessThanOrEqual(0)
    }
}

describe('弹层操作区', () => {
    const layouts = [
        { name: 'Dialog', header: DialogHeader, footer: DialogFooter },
        { name: 'Sheet', header: SheetHeader, footer: SheetFooter },
    ]

    it.each(layouts)('$name 在相邻标题与操作区之间只保留一条分隔线，正文两边各有分隔线', async ({ header, footer }) => {
        const section = (withBody: boolean) => h('div', [
            h(header, null, () => '标题'),
            withBody ? h('p', '正文') : null,
            h(footer, null, () => withBody ? '保存正文' : '确认'),
        ])
        mounted = mount(defineComponent(() => () => [section(false), section(true)]))
        const adjacent = page.getByText('确认').element()
        const separate = page.getByText('保存正文').element()
        const divider = getComputedStyle(adjacent.previousElementSibling!).borderBottomWidth
        expect(parseFloat(divider)).toBeGreaterThan(0)
        expect(getComputedStyle(adjacent).borderTopWidth).toBe('0px')
        expect(parseFloat(getComputedStyle(adjacent).paddingTop)).toBeGreaterThan(0)
        expect(getComputedStyle(separate).borderTopWidth).toBe(divider)
    })

    it('宽屏窄面板中的长操作按整颗按钮换行', async () => {
        const original = { width: innerWidth, height: innerHeight }
        onTestFinished(() => page.viewport(original.width, original.height))
        await page.viewport(WIDE_VIEWPORT.width, WIDE_VIEWPORT.height)
        const cancel = '继续编辑当前账户资料'
        const save = '保存更改并通知所有成员'
        mounted = mount(defineComponent(() => () =>
            h(SheetFooter, { style: { width: `${NARROW_VIEWPORT.width}px` } }, () => [
                h(Button, null, () => cancel),
                h(Button, null, () => save),
            ])
        ))
        const first = page.getByRole('button', { name: cancel }).element()
        const second = page.getByRole('button', { name: save }).element()
        expect(second.getBoundingClientRect().top).toBeGreaterThan(first.getBoundingClientRect().bottom)
        expect(first.getBoundingClientRect().right).toBeCloseTo(second.getBoundingClientRect().right)
    })
})

describe('弹窗关闭按钮与标题排版', () => {
    it.each(['left', 'right', 'top', 'bottom', 'dialog'] as const)('%s 方向在窄屏大字下保留可见的关闭按钮与完整文字', async side => {
        const root = document.documentElement
        const original = { width: innerWidth, height: innerHeight, fontSize: root.style.fontSize }
        onTestFinished(async () => {
            root.style.fontSize = original.fontSize
            await page.viewport(original.width, original.height)
        })
        await page.viewport(NARROW_VIEWPORT.width, NARROW_VIEWPORT.height)
        root.style.fontSize = '24px'
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, () =>
            side === 'dialog'
                ? h(DialogContent, null, () => h(DialogHeader, null, () => [
                    h(DialogTitle, null, () => LONG_TITLE),
                    h(DialogDescription, null, () => LONG_DESCRIPTION),
                ]))
                : h(SheetContent, { side }, () => h(SheetHeader, null, () => [
                    h(SheetTitle, null, () => LONG_TITLE),
                    h(SheetDescription, null, () => LONG_DESCRIPTION),
                ]))
        )))
        const panel = page.getByRole('dialog')
        const close = panel.getByRole('button')
        await expect.element(close).toBeVisible()
        const dialog = panel.element()
        const rect = close.element().getBoundingClientRect()
        const style = getComputedStyle(close.element())
        expect(style.position).toBe('absolute')
        expect(side === 'left' ? style.left : style.right).toBe(style.top)
        expect(dialog.scrollWidth).toBe(dialog.clientWidth)
        expectClearText(panel.getByRole('heading').element(), rect)
        expectClearText(panel.getByText(LONG_DESCRIPTION).element(), rect)
        await close.click()
        await expect.element(panel).not.toBeInTheDocument()
    })

    it('隐藏关闭按钮时标题可以使用整行宽度', async () => {
        mounted = mount(defineComponent(() => () => h(DialogRoot, { defaultOpen: true }, () =>
            h(DialogContent, { showCloseButton: false }, () => [
                h(DialogTitle, null, () => LONG_TITLE),
                h(DialogDescription, null, () => LONG_DESCRIPTION),
            ])
        )))
        const title = page.getByRole('heading')
        await expect.element(title).toBeVisible()
        const range = document.createRange()
        range.selectNodeContents(title.element())
        expect(range.getClientRects()[0].left).toBeCloseTo(title.element().getBoundingClientRect().left)
        expect(getComputedStyle(title.element(), '::before').cssFloat).toBe('none')
    })
})
