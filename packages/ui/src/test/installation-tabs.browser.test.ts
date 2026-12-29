import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import InstallationTabs from '../../../../apps/docs/.vitepress/theme/components/InstallationTabs.vue'
import { mount } from './browser-mount'
import docsStyles from '../../../../apps/docs/.vitepress/theme/style.css?raw'
import { compileDocsStyles } from './docs-styles'

const viewports = [
    { name: '桌面', width: 1280, height: 800 },
    { name: '窄屏', width: 375, height: 800 },
]
const NARROW_PANEL_WIDTH = 272
const LARGE_FONT_SIZE = 24

let compiler: Awaited<ReturnType<typeof compileDocsStyles>>
let stylesheet: HTMLStyleElement
let host: HTMLElement
let unmount: (() => void) | undefined

beforeAll(async () => {
    compiler = await compileDocsStyles(docsStyles)
    stylesheet = document.createElement('style')
    document.head.append(stylesheet)
})

afterEach(() => {
    unmount?.()
    unmount = undefined
    host?.remove()
})

afterAll(() => stylesheet.remove())

function getPaintBounds(element: HTMLElement): { right: number; bottom: number } {
    const bounds = element.getBoundingClientRect()
    const offsets = [...getComputedStyle(element).boxShadow.matchAll(/(-?\d*\.?\d+)px/g)]
        .map(match => Number(match[1]))
    const horizontal = offsets.filter((_, index) => index % 4 === 0)
    const vertical = offsets.filter((_, index) => index % 4 === 1)
    return {
        right: bounds.right + Math.max(0, ...horizontal),
        bottom: bounds.bottom + Math.max(0, ...vertical),
    }
}

describe.each(viewports)('安装方式页签：$name', viewport => {
    it('选中与悬停状态的投影保持在所属区域内', async () => {
        await page.viewport(viewport.width, viewport.height)
        host = document.createElement('main')
        host.className = 'vp-doc'
        document.body.append(host)
        const wrapper = mount(InstallationTabs, { attachTo: host, props: { componentName: 'countdown' } })
        unmount = wrapper.unmount
        const candidates = [host, ...host.querySelectorAll<HTMLElement>('[class]')]
            .flatMap(element => [...element.classList])
        stylesheet.textContent = compiler.build(candidates)
        const tablist = host.querySelector<HTMLElement>('[role="tablist"]')!
        expect(tablist.getAttribute('aria-label')).toBe('安装方式')
        const [cli, manual] = [...tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')]

        await expect.poll(() => getPaintBounds(cli).right).toBeLessThanOrEqual(manual.getBoundingClientRect().left)
        await userEvent.hover(cli)
        expect(getPaintBounds(cli).right).toBeLessThanOrEqual(manual.getBoundingClientRect().left)
        cli.focus()
        await userEvent.keyboard('{ArrowRight}')
        expect(manual.getAttribute('aria-selected')).toBe('true')
        expect(document.activeElement).toBe(manual)
        await expect.poll(() => getPaintBounds(manual).bottom).toBeLessThanOrEqual(tablist.getBoundingClientRect().bottom)
        await userEvent.hover(manual)
        expect(getPaintBounds(manual).bottom).toBeLessThanOrEqual(tablist.getBoundingClientRect().bottom)
        await userEvent.keyboard('{ArrowLeft}')
        expect(cli.getAttribute('aria-selected')).toBe('true')
        expect(document.activeElement).toBe(cli)
    })
})

it('放大字号后每个包管理器和复制按钮都能在窄栏内操作', async () => {
    const root = document.documentElement
    const initialSize = root.style.fontSize
    const commands = ['pnpm dlx', 'npx', 'yarn dlx', 'bunx']
    try {
        root.style.fontSize = `${LARGE_FONT_SIZE}px`
        host = document.createElement('main')
        host.className = 'vp-doc'
        host.style.width = `${NARROW_PANEL_WIDTH}px`
        document.body.append(host)
        const wrapper = mount(InstallationTabs, { attachTo: host, props: { componentName: 'countdown' } })
        unmount = wrapper.unmount
        const candidates = [host, ...host.querySelectorAll<HTMLElement>('[class]')]
            .flatMap(element => [...element.classList])
        stylesheet.textContent = compiler.build(candidates)
        const panel = host.querySelector<HTMLElement>('.vp-raw')!
        const managers = [...panel.querySelectorAll<HTMLButtonElement>('button')]
            .filter(button => /^(pnpm|npm|yarn|bun)$/u.test(button.textContent!.trim()))
        expect(managers).toHaveLength(commands.length)
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
        for (const [index, manager] of managers.entries()) {
            await userEvent.click(manager)
            expect(manager.getAttribute('aria-pressed')).toBe('true')
            expect(panel.querySelector('pre code')!.textContent).toBe(`${commands[index]} brutx-vue@latest add countdown`)
            expect(panel.scrollLeft).toBe(0)
        }
        const copy = panel.querySelector<HTMLButtonElement>('button[aria-label]')!
        expect(getComputedStyle(copy).opacity).toBe('1')
        expect(panel.querySelector('pre')!.getBoundingClientRect().right).toBeLessThanOrEqual(copy.getBoundingClientRect().left)
    } finally {
        root.style.fontSize = initialSize
    }
})

it('安装命令的复制按钮保留最近一次尝试的可访问名称', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>()
    let rejectOlder!: (error: Error) => void
    writeText.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => {
        rejectOlder = reject
    })).mockResolvedValueOnce(undefined)
    const clipboard = vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    try {
        host = document.createElement('main')
        document.body.append(host)
        const wrapper = mount(InstallationTabs, { attachTo: host, props: { componentName: 'countdown' } })
        unmount = wrapper.unmount
        const command = host.querySelector('pre code')?.textContent
        const button = page.getByRole('button', { name: '复制安装命令' })
        await button.click()
        await button.click()
        const copied = page.getByRole('button', { name: '已复制' })
        await expect.element(copied).toBeInTheDocument()
        rejectOlder(new Error('Permission denied'))
        await expect.poll(() => consoleError.mock.calls.length).toBe(1)
        await expect.element(copied).toBeInTheDocument()
        expect(writeText.mock.calls).toEqual([[command], [command]])
        await page.getByRole('button', { name: 'bun', exact: true }).click()
        await expect.element(button).toBeInTheDocument()
        writeText.mockRejectedValueOnce(new Error('Permission denied'))
        await button.click()
        const failed = page.getByRole('button', { name: '复制失败' })
        await expect.element(failed).toBeInTheDocument()
        await failed.click()
        await expect.element(copied).toBeInTheDocument()
        expect(writeText).toHaveBeenLastCalledWith('bunx brutx-vue@latest add countdown')
    } finally {
        clipboard.mockRestore()
        consoleError.mockRestore()
    }
})
