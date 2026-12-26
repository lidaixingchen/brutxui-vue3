import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import HeaderSection from './HeaderSection.vue'

const NAV_ITEMS = [
    '产品与解决方案',
    '团队协作工作台',
    '客户服务与支持',
    '开发者资源中心',
    '企业安全与合规',
    '价格与订阅方案',
].map((label, index) => ({ label, href: `#part-${index}` }))

let mounted: ReturnType<typeof mount> | null = null

afterEach(() => {
    mounted?.unmount()
    mounted = null
})

function expectLabelInsideButton(button: HTMLElement) {
    // 悬停时反向平移的命中层也计入 scrollHeight，文字边界由实际内容决定。
    const range = document.createRange()
    range.selectNodeContents(button)
    const text = range.getBoundingClientRect()
    const bounds = button.getBoundingClientRect()
    expect(text.top).toBeGreaterThanOrEqual(bounds.top + button.clientTop)
    expect(text.bottom).toBeLessThanOrEqual(bounds.top + button.clientTop + button.clientHeight)
    expect(text.left).toBeGreaterThanOrEqual(bounds.left + button.clientLeft)
    expect(text.right).toBeLessThanOrEqual(bounds.left + button.clientLeft + button.clientWidth)
}

describe.each([200, 768, 944, 960, 1024])('HeaderSection layout in a %ipx container', width => {
    it('keeps the brand, CTA, and one navigation path within the available width', async () => {
        mounted = mount(defineComponent({
            setup: () => () => h('div', { style: { width: String(width) + 'px' } }, [
                h(HeaderSection, {
                    logoText: 'BRUTX',
                    navItems: NAV_ITEMS,
                    ctaText: '立即开始使用并查看组件文档',
                }),
            ]),
        }))
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

        const inner = mounted.element.querySelector<HTMLElement>('.header-section-inner')!
        const brand = mounted.element.querySelector<HTMLElement>('.header-section-brand')!
        const cta = mounted.element.querySelector<HTMLElement>('.header-section-cta')!
        const menu = mounted.element.querySelector<HTMLElement>('.header-section-menu-trigger')!
        const nav = mounted.element.querySelector<HTMLElement>('.header-section-nav')!
        const inlineNavigationVisible = getComputedStyle(nav).display !== 'none'
        const menuVisible = getComputedStyle(menu).display !== 'none'

        expect(brand.getBoundingClientRect().width).toBeGreaterThan(0)
        expect(cta.getBoundingClientRect().width).toBeGreaterThan(0)
        expectLabelInsideButton(cta)
        expect(inner.scrollWidth).toBeLessThanOrEqual(inner.clientWidth)
        expect(inlineNavigationVisible || menuVisible).toBe(true)

        if (inlineNavigationVisible) {
            const brandBounds = brand.getBoundingClientRect()
            const actionsBounds = cta.parentElement!.getBoundingClientRect()
            for (const link of nav.querySelectorAll('a')) {
                const bounds = link.getBoundingClientRect()
                expect(bounds.left).toBeGreaterThanOrEqual(brandBounds.right)
                expect(bounds.right).toBeLessThanOrEqual(actionsBounds.left)
                expect(link.scrollHeight).toBeLessThanOrEqual(link.clientHeight)
            }
        }

        if (width === 200) {
            const lineHeight = Number.parseFloat(getComputedStyle(cta).lineHeight)
            expect(cta.clientHeight).toBeGreaterThan(lineHeight)
            await userEvent.hover(cta)
            expectLabelInsideButton(cta)
        }
    })
})

describe.each([
    { layout: 'inline', width: '64rem' },
    { layout: 'drawer', width: '24rem' },
])('HeaderSection $layout navigation', ({ layout, width }) => {
    it('follows the native link on Enter and sends the item index', async () => {
        const emitted: number[] = []
        const previousUrl = location.href
        const destinationId = 'header-navigation-destination'
        const destinationHref = `#${destinationId}`
        const label = 'Navigation destination'
        mounted = mount(defineComponent({
            setup: () => () => h('div', { style: { width } }, [
                h(HeaderSection, {
                    navItems: [{ label: 'Open settings' }, { label, href: destinationHref }],
                    onNavClick: (index: number) => emitted.push(index),
                }),
                h('section', { id: destinationId }, 'Destination'),
            ]),
        }))

        try {
            if (layout === 'drawer') {
                const menu = mounted.element.querySelector<HTMLElement>('.header-section-menu-trigger')!
                await userEvent.click(menu)
            }
            const link = page.getByRole('link', { name: label })
            await expect.element(link).toHaveAttribute('href', destinationHref)
            const anchor = link.element() as HTMLAnchorElement
            anchor.focus()
            await userEvent.keyboard('[Enter]')

            await expect.poll(() => location.hash).toBe(destinationHref)
            expect(emitted).toEqual([1])
            await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
        } finally {
            history.replaceState(history.state, '', previousUrl)
        }
    })
})

it('指针打开菜单时即使按钮未获得焦点，按 Esc 也回到菜单按钮', async () => {
    mounted = mount(defineComponent({
        setup: () => () => h('div', { style: { width: '24rem' } }, [
            h(HeaderSection, { navItems: NAV_ITEMS }),
        ]),
    }))

    const header = mounted.element.querySelector<HTMLElement>('header')!
    const menu = mounted.element.querySelector<HTMLElement>('.header-section-menu-trigger')!
    const dialog = page.getByRole('dialog')
    header.focus()
    menu.click()
    await expect.element(dialog).toBeVisible()
    await userEvent.keyboard('[Escape]')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(menu).toHaveFocus()
})

it('closes the mobile drawer and focuses the corresponding desktop item when its container widens', async () => {
    const width = ref('24rem')
    const primaryItem = NAV_ITEMS[0]
    const activeItem = NAV_ITEMS[1]
    mounted = mount(defineComponent({
        setup: () => () => h('div', { style: { width: width.value } }, [
            h(HeaderSection, { navItems: [primaryItem, activeItem] }),
        ]),
    }))

    const menu = mounted.element.querySelector<HTMLElement>('.header-section-menu-trigger')!
    const dialog = page.getByRole('dialog')
    const link = page.getByRole('link', { name: activeItem.label })
    menu.focus()
    await userEvent.keyboard('[Enter]')
    await expect.element(dialog).toBeVisible()
    const mobileLink = link.element() as HTMLElement
    mobileLink.focus()

    width.value = '64rem'
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(link).toHaveFocus()
    await userEvent.tab()
    expect(document.activeElement).toBe(mounted.element.querySelector('.header-section-cta'))

    width.value = '24rem'
    await expect.element(menu).toBeVisible()
    menu.focus()
    await userEvent.keyboard('[Enter]')
    await expect.element(dialog).toBeVisible()
    await userEvent.keyboard('[Escape]')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(menu).toHaveFocus()
})

it('focuses the desktop CTA when the focused drawer action has no desktop counterpart', async () => {
    const width = ref('24rem')
    const ctaText = 'Get started'
    mounted = mount(defineComponent({
        setup: () => () => h('div', { style: { width: width.value } }, [
            h(HeaderSection, { ctaText }),
        ]),
    }))

    const menu = mounted.element.querySelector<HTMLElement>('.header-section-menu-trigger')!
    const dialog = page.getByRole('dialog')
    menu.focus()
    await userEvent.keyboard('[Enter]')
    await expect.element(dialog).toBeVisible()
    const close = dialog.getByRole('button', { name: '关闭' }).element() as HTMLElement
    close.focus()

    width.value = '64rem'
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: ctaText })).toHaveFocus()
})
