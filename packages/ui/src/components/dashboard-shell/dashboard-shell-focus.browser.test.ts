import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createApp, h, nextTick, type App } from 'vue'
import '../../../dist/styles.css'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import DashboardShell from './DashboardShell.vue'

const VIEWPORT_HEIGHT = 844
const NARROW_WIDTH = 320
const WIDE_WIDTH = 1024
let host: HTMLDivElement | undefined
let app: App | undefined
let originalViewport: { width: number; height: number } | undefined

async function mountShell(width: number) {
    originalViewport = { width: window.innerWidth, height: window.innerHeight }
    await page.viewport(width, VIEWPORT_HEIGHT)
    host = document.createElement('div')
    host.style.width = `${width}px`
    document.body.appendChild(host)
    app = createApp({
        render: () => h(DashboardShell, null, {
            sidebar: ({ close }: { close: () => void }) => [
                h('a', { href: '#dashboard', onClick: (event: Event) => { event.preventDefault(); close() } }, 'Dashboard'),
                h('input', { 'aria-label': 'Find a section' }),
            ],
            default: () => h('button', { type: 'button' }, 'Main action'),
        }),
    })
    app.provide(LOCALE_INJECTION_KEY, en)
    app.mount(host)
    await nextTick()
    host.tabIndex = -1
    host.focus()
}

afterEach(async () => {
    app?.unmount()
    app = undefined
    host?.remove()
    host = undefined
    if (originalViewport) await page.viewport(originalViewport.width, originalViewport.height)
    originalViewport = undefined
})

describe('DashboardShell responsive focus', () => {
    it('contains forward and backward Tab in the sidebar and returns focus on Escape', async () => {
        await mountShell(NARROW_WIDTH)
        const trigger = page.getByRole('button', { name: en.dashboardShell.openNavigation })
        await userEvent.tab()
        await expect.element(trigger).toHaveFocus()
        await userEvent.keyboard('{Enter}')

        const dialog = page.getByRole('dialog', { name: en.dashboardShell.sidebarNavigation })
        await expect.element(dialog).toHaveAttribute('aria-modal', 'true')
        await expect.element(dialog).not.toHaveAttribute('aria-describedby')
        const close = dialog.getByRole('button', { name: en.dashboardShell.closeNavigation })
        await expect.element(close).toHaveFocus()
        await userEvent.tab({ shift: true })
        await expect.element(dialog.getByRole('button', { name: en.dashboardShell.signOut })).toHaveFocus()
        await userEvent.tab()
        await expect.element(close).toHaveFocus()
        await userEvent.tab()
        await expect.element(dialog.getByRole('link', { name: 'Dashboard' })).toHaveFocus()
        await userEvent.keyboard('{Escape}')
        await expect.element(dialog).not.toBeInTheDocument()
        await expect.element(trigger).toHaveFocus()
    })

    it('returns focus after backdrop and close button clicks', async () => {
        await mountShell(NARROW_WIDTH)
        const trigger = page.getByRole('button', { name: en.dashboardShell.openNavigation })
        await trigger.click()
        const overlay = host!.querySelector<HTMLElement>('.bg-brutal-overlay')!
        await page.elementLocator(overlay).click({ position: { x: overlay.clientWidth - 1, y: 1 } })
        await expect.element(trigger).toHaveFocus()

        await trigger.click()
        await page.getByRole('button', { name: en.dashboardShell.closeNavigation }).click()
        await expect.element(trigger).toHaveFocus()
    })

    it('保留导航筛选内容，关闭重开和切换到桌面均沿用原输入', async () => {
        await mountShell(NARROW_WIDTH)
        const trigger = page.getByRole('button', { name: en.dashboardShell.openNavigation })
        const search = page.getByRole('textbox', { name: 'Find a section' })
        await trigger.click()
        await search.fill('reports')
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
        await trigger.click()
        await expect.element(search).toHaveValue('reports')
        await search.click()
        await expect.element(search).toHaveFocus()

        host!.style.width = `${WIDE_WIDTH}px`
        await page.viewport(WIDE_WIDTH, VIEWPORT_HEIGHT)
        await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
        await expect.element(search).toHaveValue('reports')
        await expect.element(search).toHaveFocus()
        await expect.element(page.getByRole('button', { name: 'Main action' })).toBeVisible()
    })

    it('focuses the visible sidebar when resize removes its close button', async () => {
        await mountShell(NARROW_WIDTH)
        const navigation = page.getByRole('complementary', { name: en.dashboardShell.sidebarNavigation })
        const trigger = page.getByRole('button', { name: en.dashboardShell.openNavigation })
        await trigger.click()
        await expect.element(page.getByRole('button', { name: en.dashboardShell.closeNavigation })).toHaveFocus()

        host!.style.width = `${WIDE_WIDTH}px`
        await page.viewport(WIDE_WIDTH, VIEWPORT_HEIGHT)
        await expect.element(navigation).toHaveFocus()

        host!.style.width = `${NARROW_WIDTH}px`
        await page.viewport(NARROW_WIDTH, VIEWPORT_HEIGHT)
        await expect.element(trigger).toHaveFocus()
    })

    it('allows keyboard navigation from the desktop sidebar into the main content', async () => {
        await mountShell(WIDE_WIDTH)
        await expect.element(page.getByRole('complementary', { name: en.dashboardShell.sidebarNavigation })).toBeVisible()
        await userEvent.tab()
        await expect.element(page.getByRole('link', { name: 'Dashboard' })).toHaveFocus()
        await userEvent.tab()
        await expect.element(page.getByRole('textbox', { name: 'Find a section' })).toHaveFocus()
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: en.dashboardShell.signOut })).toHaveFocus()
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: 'Main action' })).toHaveFocus()
    })
})

it('侧栏插槽可以在导航完成后关闭移动抽屉并恢复焦点', async () => {
    await mountShell(NARROW_WIDTH)
    const trigger = page.getByRole('button', { name: en.dashboardShell.openNavigation })
    await trigger.click()
    const link = page.getByRole('link', { name: 'Dashboard' })
    await expect.element(link).toBeVisible()
    await link.click()
    await expect.element(trigger).toHaveFocus()
})
