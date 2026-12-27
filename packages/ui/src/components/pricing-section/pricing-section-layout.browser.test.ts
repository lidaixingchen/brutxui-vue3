import { afterEach, describe, expect, it, vi } from 'vitest'
import { cdp, commands, page, userEvent } from 'vitest/browser'
import { createApp, h, nextTick, ref, type App } from 'vue'
import '../../../dist/styles.css'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import PricingSection from './PricingSection.vue'

const VIEWPORT_HEIGHTS = { mobile: 844, desktop: 1000 }
const POPULAR_TEXT = '最具性价比'
const LONG_POPULAR_TEXT = '企业级专属权益推荐方案长期活动推荐用户优先体验计划'
const LAYOUT_CASES = [
    { viewportWidth: 320, containerWidth: 234, viewportHeight: VIEWPORT_HEIGHTS.mobile },
    { viewportWidth: 390, containerWidth: 304, viewportHeight: VIEWPORT_HEIGHTS.mobile },
    { viewportWidth: 1440, containerWidth: 650, viewportHeight: VIEWPORT_HEIGHTS.desktop },
]

const plans = [
    {
        name: 'Starter',
        description: 'For side projects',
        priceMonthly: '$0',
        priceAnnually: '$0',
        features: [
            { text: 'Priority support', included: true },
            { text: 'Custom themes', included: false },
        ],
        buttonText: 'Get Started',
    },
    {
        name: 'Pro',
        description: 'For professionals',
        priceMonthly: '$19',
        priceAnnually: '$15',
        features: [{ text: 'All components', included: true }],
        popular: true,
        buttonText: 'Go Pro',
    },
    {
        name: 'Team',
        description: 'For teams',
        priceMonthly: '$49',
        priceAnnually: '$39',
        features: [{ text: 'Team access', included: true }],
        buttonText: 'Contact Sales',
    },
]

let host: HTMLDivElement | null = null
let app: App | null = null
let originalViewport: { width: number; height: number } | null = null

afterEach(async () => {
    app?.unmount()
    app = null
    host?.remove()
    host = null
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = null
    }
})

function mountPricingSection(
    containerWidth: number,
    popularText: string,
    customProps: () => InstanceType<typeof PricingSection>['$props'] = () => ({}),
) {
    host = document.createElement('div')
    Object.assign(host.style, {
        position: 'fixed',
        left: '50%',
        top: '0',
        width: `${containerWidth}px`,
        transform: 'translateX(-50%)',
    })
    document.body.appendChild(host)

    app = createApp({ render: () => h(PricingSection, { plans, billingMode: 'toggle', popularText, ...customProps() }) })
    app.provide(LOCALE_INJECTION_KEY, en)
    app.mount(host)
}

function getPlanGrid() {
    return host!.querySelector<HTMLElement>('[role="list"]')!
}

function getTextRects(element: Element) {
    const range = document.createRange()
    range.selectNodeContents(element)
    return Array.from(range.getClientRects())
}

describe('PricingSection responsive badge layout', () => {
    it.each([
        { containerWidth: 480, columnCount: 1 },
        { containerWidth: 600, columnCount: 2 },
        { containerWidth: 720, columnCount: 2 },
        { containerWidth: 1024, columnCount: 3 },
    ])('按 $containerWidth px 容器排为 $columnCount 列', async ({ containerWidth, columnCount }) => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(1440, VIEWPORT_HEIGHTS.desktop)
        mountPricingSection(containerWidth, POPULAR_TEXT)
        const grid = getPlanGrid()
        const gridStyle = getComputedStyle(grid)
        expect(gridStyle.gridTemplateColumns.split(' ')).toHaveLength(columnCount)

        for (const list of grid.querySelectorAll('ul')) {
            const footer = list.parentElement!.nextElementSibling!
            const spacing = footer.getBoundingClientRect().top - list.getBoundingClientRect().bottom
            expect(spacing).toBeGreaterThanOrEqual(parseFloat(getComputedStyle(footer).paddingTop))
        }

        for (const button of grid.querySelectorAll('button')) {
            const bounds = button.getBoundingClientRect()
            for (const text of getTextRects(button)) {
                expect(text.top).toBeGreaterThan(bounds.top)
                expect(text.bottom).toBeLessThan(bounds.bottom)
            }
        }
    })

    it.each(LAYOUT_CASES)(
        'keeps the recommendation label readable at $viewportWidth px in a $containerWidth px container',
        async ({ viewportWidth, containerWidth, viewportHeight }) => {
            originalViewport = { width: window.innerWidth, height: window.innerHeight }
            await page.viewport(viewportWidth, viewportHeight)
            mountPricingSection(containerWidth, POPULAR_TEXT)
            await nextTick()
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

            const grid = getPlanGrid()
            const popularPlan = Array.from(grid.children).find(plan => plan.textContent?.includes(POPULAR_TEXT)) as HTMLElement
            const badge = Array.from(popularPlan.querySelectorAll('span')).find(
                element => element.textContent?.trim() === POPULAR_TEXT,
            )!
            const ribbon = popularPlan.querySelector<HTMLElement>('.bg-pattern-hazard')!
            const planRect = popularPlan.getBoundingClientRect()
            const badgeRect = badge.getBoundingClientRect()
            const badgeTextRects = getTextRects(badge)
            const ribbonRect = ribbon.getBoundingClientRect()
            const titleRect = popularPlan.querySelector('h3')!.getBoundingClientRect()

            expect(badgeTextRects).toHaveLength(1)
            expect(badgeRect.left).toBeGreaterThanOrEqual(planRect.left)
            expect(badgeRect.right).toBeLessThanOrEqual(planRect.right)
            expect(badgeRect.bottom).toBeLessThanOrEqual(titleRect.top)

            for (const rect of badgeTextRects) {
                const topElement = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2)
                expect(topElement === badge || badge.contains(topElement)).toBe(true)
            }

            const textOverlap = badgeTextRects.find(rect =>
                Math.min(rect.bottom, ribbonRect.bottom) > Math.max(rect.top, ribbonRect.top)
                && Math.min(rect.right, ribbonRect.right) > Math.max(rect.left, ribbonRect.left),
            )
            if (textOverlap) {
                const x = (Math.max(textOverlap.left, ribbonRect.left) + Math.min(textOverlap.right, ribbonRect.right)) / 2
                const y = (Math.max(textOverlap.top, ribbonRect.top) + Math.min(textOverlap.bottom, ribbonRect.bottom)) / 2
                const topElement = document.elementFromPoint(x, y)
                expect(topElement === badge || badge.contains(topElement)).toBe(true)
            }
        },
    )

    it('wraps a long custom recommendation label within its plan card', async () => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(1440, VIEWPORT_HEIGHTS.desktop)
        mountPricingSection(1024, LONG_POPULAR_TEXT)
        await nextTick()
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

        const grid = getPlanGrid()
        const popularPlan = Array.from(grid.children).find(
            plan => plan.textContent?.includes(LONG_POPULAR_TEXT),
        ) as HTMLElement
        const badge = Array.from(popularPlan.querySelectorAll('span')).find(
            element => element.textContent?.trim() === LONG_POPULAR_TEXT,
        )!
        const planRect = popularPlan.getBoundingClientRect()
        const badgeRect = badge.getBoundingClientRect()
        const titleRect = popularPlan.querySelector('h3')!.getBoundingClientRect()

        expect(getTextRects(badge).length).toBeGreaterThan(1)
        expect(badgeRect.left).toBeGreaterThanOrEqual(planRect.left)
        expect(badgeRect.right).toBeLessThanOrEqual(planRect.right)
        expect(badgeRect.bottom).toBeLessThanOrEqual(titleRect.top)
    })

    it('推荐文案保持清晰，装饰条仅在允许动态效果时强调一次', async () => {
        mountPricingSection(650, POPULAR_TEXT)
        const badge = page.getByText(POPULAR_TEXT, { exact: true })
        const session = cdp() as unknown as {
            send(method: string, params?: Record<string, unknown>): Promise<unknown>
        }
        try {
            await session.send('Emulation.setEmulatedMedia', {
                features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
            })
            const ribbon = host!.querySelector('.bg-pattern-hazard')!
            expect(getComputedStyle(badge.element()).animationName).toBe('none')
            expect(getComputedStyle(ribbon).animationName).toBe('pulse')
            expect(getComputedStyle(ribbon).animationIterationCount).toBe('1')
            await session.send('Emulation.setEmulatedMedia', {
                features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
            })
            await expect.element(badge).toBeVisible()
            expect(getComputedStyle(ribbon).animationName).toBe('none')
            expect(getComputedStyle(badge.element()).animationName).toBe('none')
        } finally {
            await session.send('Emulation.setEmulatedMedia', { features: [] })
        }
    })
})

describe('PricingSection billing and plan activation', () => {
    it('放大根字号时英文计费选项各自保持一行', async () => {
        const root = document.documentElement
        const fontSize = root.style.fontSize
        const zoomedFontSize = '150%'
        try {
            root.style.fontSize = zoomedFontSize
            mountPricingSection(LAYOUT_CASES[0].containerWidth, POPULAR_TEXT)
            await nextTick()
            for (const name of ['Monthly', 'Annually']) {
                const tab = page.getByRole('tab', { name }).element()
                expect(getTextRects(tab).filter(rect => rect.width > 0)).toHaveLength(1)
                expect(tab.scrollWidth).toBeLessThanOrEqual(tab.clientWidth)
            }
        } finally {
            root.style.fontSize = fontSize
        }
    })

    it('窄容器完整容纳长标题、计费选项、推荐标记和购买按钮', async () => {
        const narrowWidth = 185
        const longWord = 'StudioMembershipInternational'
        mountPricingSection(narrowWidth, longWord, () => ({
            title: longWord,
            subtitle: longWord,
            plans: [{ name: longWord, description: longWord, features: [longWord], popular: true, priceMonthly: '$1234' }],
        }))
        host!.style.fontSize = '1.5rem'
        await nextTick()
        const root = host!.firstElementChild!
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
        for (const el of root.querySelectorAll('button, [role="listitem"], h2, li')) {
            expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
        }
    })

    it('keeps each billing option aligned with its segment while pressed', async () => {
        mountPricingSection(LAYOUT_CASES[0].containerWidth, POPULAR_TEXT)
        for (const name of ['Monthly', 'Annually']) {
            const tab = page.getByRole('tab', { name }).element()
            await userEvent.hover(tab)
            const before = tab.getBoundingClientRect()
            await commands.pressPrimaryPointer()
            try {
                expect(tab.matches(':active')).toBe(true)
                await Promise.all(tab.getAnimations().map(animation => animation.finished))
                const pressed = tab.getBoundingClientRect()
                expect(pressed.left).toBe(before.left)
                expect(pressed.top).toBe(before.top)
            } finally {
                await commands.releasePrimaryPointer()
            }
        }
    })

    it.each(LAYOUT_CASES)('keeps focus, period and price aligned at $viewportWidth px', async ({ viewportWidth, viewportHeight, containerWidth }) => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(viewportWidth, viewportHeight)
        mountPricingSection(containerWidth, POPULAR_TEXT)

        const monthly = page.getByRole('tab', { name: 'Monthly' })
        const annually = page.getByRole('tab', { name: 'Annually' })
        const firstTab = monthly.element() as HTMLButtonElement
        firstTab.focus()
        await expect.element(monthly).toHaveFocus()

        for (const key of ['ArrowRight', 'Home', 'End', 'ArrowLeft']) {
            const isAnnual = key === 'ArrowRight' || key === 'End'
            const active = isAnnual ? annually : monthly
            await userEvent.keyboard(`{${key}}`)
            await expect.element(active).toHaveFocus()
            await expect.element(active).toHaveAttribute('aria-selected', 'true')
            await expect.element(page.getByText(isAnnual ? '$15' : '$19', { exact: true })).toBeVisible()
            const label = isAnnual ? en.pricingSection.perMonthBilledAnnually : en.pricingSection.perMonth
            await expect.element(page.getByText(label, { exact: true }).first()).toBeVisible()
            await userEvent.keyboard('{Enter}')
            await expect.element(active).toHaveAttribute('aria-selected', 'true')
        }
    })

    it('limits plan activation to the purchase buttons', async () => {
        const onPlanSelect = vi.fn()
        mountPricingSection(1024, POPULAR_TEXT, () => ({ onPlanSelect }))
        expect(page.getByRole('button').all()).toHaveLength(plans.length)

        await page.getByRole('heading', { name: 'Pro', exact: true }).click()
        expect(onPlanSelect).not.toHaveBeenCalled()
        const purchase = page.getByRole('button', { name: 'Go Pro' })
        await purchase.click()
        await userEvent.keyboard('{Enter}')
        await userEvent.keyboard(' ')
        expect(onPlanSelect.mock.calls).toEqual([['Pro'], ['Pro'], ['Pro']])
    })

    it('uses the focused tab for arrow navigation after a declined pointer request', async () => {
        const requestUpdate = vi.fn()
        mountPricingSection(650, POPULAR_TEXT, () => ({ modelValue: 'monthly', 'onUpdate:modelValue': requestUpdate }))
        const monthly = page.getByRole('tab', { name: 'Monthly' })
        await page.getByRole('tab', { name: 'Annually' }).click()
        await expect.element(monthly).toHaveAttribute('aria-selected', 'true')
        await userEvent.keyboard('{ArrowLeft}')
        expect(requestUpdate.mock.calls).toEqual([['annually']])
        await expect.element(monthly).toHaveFocus()
    })

    it('moves focus with delayed parent billing updates only while the toggle retains focus', async () => {
        const modelValue = ref<'monthly' | 'annually'>('monthly')
        const requestUpdate = vi.fn()
        mountPricingSection(650, POPULAR_TEXT, () => ({ modelValue: modelValue.value, 'onUpdate:modelValue': requestUpdate }))
        const monthly = page.getByRole('tab', { name: 'Monthly' })
        const annually = page.getByRole('tab', { name: 'Annually' })

        await monthly.click()
        await userEvent.keyboard('{ArrowRight}')
        expect(requestUpdate.mock.calls).toEqual([['annually']])
        await expect.element(monthly).toHaveFocus()

        modelValue.value = 'annually'
        await expect.element(annually).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(requestUpdate.mock.calls).toEqual([['annually']])

        await userEvent.keyboard('{Home}')
        expect(requestUpdate.mock.calls).toEqual([['annually'], ['monthly']])
        await userEvent.tab()
        const buy = page.getByRole('button', { name: 'Get Started' })
        await expect.element(buy).toHaveFocus()
        modelValue.value = 'monthly'
        await expect.element(monthly).toHaveAttribute('aria-selected', 'true')
        await expect.element(buy).toHaveFocus()
    })
})
