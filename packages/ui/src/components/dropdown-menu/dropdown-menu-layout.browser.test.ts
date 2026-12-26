import { expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { DropdownMenuRoot, DropdownMenuSub, DropdownMenuTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import { floatingContentSideOffsets } from '@/lib/floating-content-variants'
import DropdownMenuContent from './DropdownMenuContent.vue'
import DropdownMenuCheckboxItem from './DropdownMenuCheckboxItem.vue'
import DropdownMenuItem from './DropdownMenuItem.vue'
import DropdownMenuLabel from './DropdownMenuLabel.vue'
import DropdownMenuShortcut from './DropdownMenuShortcut.vue'
import DropdownMenuSubContent from './DropdownMenuSubContent.vue'
import DropdownMenuSubTrigger from './DropdownMenuSubTrigger.vue'
import '../../../dist/styles.css'

const MENU_WIDTH = 320
const VIEWPORT_HEIGHT = 640
const INITIAL = { width: innerWidth, height: innerHeight }
const LABEL = 'ProjectDocumentationReviewJanuary'.repeat(2)

async function openMenu(dir: 'ltr' | 'rtl', collisionPadding?: number) {
    await page.viewport(MENU_WIDTH, VIEWPORT_HEIGHT)
    const wrapper = mount({
        render: () => h(DropdownMenuRoot, { dir }, () => [
            h(DropdownMenuTrigger, { style: { position: 'fixed', top: 0, right: 0 } }, () => '操作'),
            h(DropdownMenuContent, { align: 'end', collisionPadding }, () => [
                h(DropdownMenuLabel, { inset: true }, () => LABEL),
                h(DropdownMenuCheckboxItem, { defaultChecked: true }, () => h('span', '标星')),
                h(DropdownMenuItem, { inset: true }, () => [
                    h('span', '重命名'),
                    h(DropdownMenuShortcut, () => '⌘R'),
                ]),
                h(DropdownMenuSub, () => [
                    h(DropdownMenuSubTrigger, { inset: true }, () => h('span', '分享')),
                    h(DropdownMenuSubContent, { collisionPadding }, () => h(DropdownMenuItem, () => '导出')),
                ]),
            ]),
        ]),
    })
    onTestFinished(async () => {
        wrapper.unmount()
        await page.viewport(INITIAL.width, INITIAL.height)
    })
    await userEvent.click(page.getByRole('button', { name: '操作' }))
    const menu = page.getByRole('menu')
    await expect.element(menu).toBeVisible()
    return menu.element()
}

it('长分组标题可换行，菜单与子菜单为硬阴影保留边距', async () => {
    const menu = await openMenu('ltr')
    const hasSpace = (panel: Element) => {
        const { left, right } = panel.getBoundingClientRect()
        return Math.round(Math.min(left, innerWidth - right)) >= floatingContentSideOffsets.dropdownMenu
    }
    await expect.poll(() => hasSpace(menu)).toBe(true)
    expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth)
    await userEvent.click(page.getByRole('menuitem', { name: '分享' }))
    const item = page.getByRole('menuitem', { name: '导出' })
    await expect.element(item).toBeVisible()
    await expect.poll(() => hasSpace(item.element().closest('[role="menu"]')!)).toBe(true)
})

it('调用方可以将碰撞边距显式设为零', async () => {
    const menu = await openMenu('ltr', 0)
    await expect.poll(() => Math.round(menu.getBoundingClientRect().right)).toBe(innerWidth)
})

it('按 Escape 后立即释放菜单命中区域并允许触发器再次打开', async () => {
    const menu = await openMenu('ltr')
    const action = page.getByRole('menuitem', { name: /重命名/ })
    await expect.element(action).toBeVisible()
    await Promise.all(menu.getAnimations().map(animation => animation.finished))
    const bounds = action.element().getBoundingClientRect()
    await userEvent.keyboard('{Escape}')
    await new Promise(requestAnimationFrame)
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
    expect(menu.contains(hit)).toBe(false)
    expect(menu.contains(document.activeElement)).toBe(false)
    const trigger = page.getByRole('button', { name: '操作' })
    await expect.element(trigger).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.element(action).toBeVisible()
})

it('RTL 布局将复选标记放在开头，快捷键与子菜单箭头放在末尾', async () => {
    await openMenu('rtl')
    const check = page.getByRole('menuitemcheckbox').element()
    const icon = check.querySelector('[aria-hidden="true"]')!
    const label = page.getByText('标星', { exact: true }).element()
    expect(icon.getBoundingClientRect().left).toBeGreaterThan(label.getBoundingClientRect().right)

    const text = page.getByText('重命名', { exact: true }).element()
    const shortcut = page.getByText('⌘R', { exact: true }).element()
    const arrow = page.getByRole('menuitem', { name: '分享' }).element().querySelector('svg')!
    expect(shortcut.getBoundingClientRect().right).toBeLessThan(text.getBoundingClientRect().left)
    expect(Math.round(shortcut.getBoundingClientRect().left)).toBe(Math.round(arrow.getBoundingClientRect().left))
    expect(getComputedStyle(arrow).rotate).toBe('180deg')
})
