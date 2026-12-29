import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { nextTick } from 'vue'
import ComponentApi from '../../../../apps/docs/.vitepress/theme/components/ComponentApi.vue'
import buttonData from '../../../../apps/docs/.vitepress/api-generated/button.zh-CN.json'
import countdownEnglish from '../../../../apps/docs/.vitepress/api-generated/countdown.en.json'
import countdownData from '../../../../apps/docs/.vitepress/api-generated/countdown.zh-CN.json'
import selectData from '../../../../apps/docs/.vitepress/api-generated/select.zh-CN.json'
import type { ApiGroup } from '../../../../apps/docs/.vitepress/api-types'
import { calculateContrastRatio } from '../../../shared/src/color-contrast'
import docsStyles from '../../../../apps/docs/.vitepress/theme/style.css?raw'
import { mount } from './browser-mount'
import { compileDocsStyles } from './docs-styles'

const MINIMUM_TEXT_CONTRAST = 4.5
const COLOR_PROBE_SIZE = 1
const NARROW_PANEL_WIDTH = 272
const LARGE_FONT_SIZE = 24
const viewports = [
    { name: '桌面', width: 1280, height: 800 },
    { name: '窄屏', width: 375, height: 800 },
]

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
    document.documentElement.classList.remove('dark')
    unmount?.()
    host.remove()
})

afterAll(() => stylesheet.remove())

async function getPressedBounds(button: HTMLButtonElement) {
    button.focus()
    await userEvent.keyboard('[Space>]')
    button.getAnimations().forEach(animation => animation.finish())
    const bounds = button.getBoundingClientRect()
    const active = button.matches(':active')
    await userEvent.keyboard('[/Space]')
    return { bounds, active }
}

async function mountApi(viewport: { width: number; height: number }, data: ApiGroup = countdownData as ApiGroup) {
    await page.viewport(viewport.width, viewport.height)
    host = document.createElement('main')
    host.className = 'vp-doc'
    document.body.append(host)
    const wrapper = mount(ComponentApi, {
        attachTo: host,
        props: { name: data.name, data },
    })
    unmount = wrapper.unmount
    await nextTick()
    const candidates = [host, ...host.querySelectorAll<HTMLElement>('[class]')]
        .flatMap(element => [...element.classList])
    stylesheet.textContent = compiler.build(candidates)
}

function resolveCssColor(color: string): string {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = COLOR_PROBE_SIZE
    const context = canvas.getContext('2d')!
    context.fillStyle = color
    context.fillRect(0, 0, COLOR_PROBE_SIZE, COLOR_PROBE_SIZE)
    const [red, green, blue] = context.getImageData(0, 0, COLOR_PROBE_SIZE, COLOR_PROBE_SIZE).data
    return `rgb(${red}, ${green}, ${blue})`
}

it.each([countdownData, countdownEnglish])('窄栏中 $locale 的属性、事件与插槽沿用各自的表头', async data => {
    await mountApi({ width: NARROW_PANEL_WIDTH, height: window.innerHeight }, data as ApiGroup)
    const tables = [...host.querySelectorAll('table')]
    expect(tables.some(table => table.querySelector('.component-api-default-cell'))).toBe(true)
    expect(tables.some(table => !table.querySelector('.component-api-default-cell'))).toBe(true)
    for (const table of tables) {
        const headers = [...table.querySelectorAll('th')].map(cell => cell.textContent)
        for (const row of table.querySelectorAll('.component-api-member-summary')) {
            expect([...row.querySelectorAll('td')].map(cell => cell.dataset.label)).toEqual(headers)
        }
    }
})

it('窄栏放大字号时搜索和筛选都能完整显示，清除后可继续输入', async () => {
    const root = document.documentElement
    const initialSize = root.style.fontSize
    try {
        root.style.fontSize = `${LARGE_FONT_SIZE}px`
        await mountApi({ width: NARROW_PANEL_WIDTH, height: window.innerHeight }, selectData as ApiGroup)
        const panel = host.querySelector<HTMLElement>('.component-api-root')!
        const controls = host.querySelector<HTMLElement>('.component-api-controls')!
        const input = controls.querySelector('input')!
        const trigger = controls.querySelector<HTMLButtonElement>('.component-api-select-trigger')!
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
        expect(trigger.getBoundingClientRect().right).toBeLessThanOrEqual(panel.getBoundingClientRect().right)
        await userEvent.fill(input, 'value')
        await userEvent.tab()
        const button = controls.querySelector<HTMLButtonElement>('.component-api-search button')!
        await expect.element(button).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        await expect.element(input).toHaveFocus()
        expect(input.value).toBe('')
        expect(panel.scrollLeft).toBe(0)
        await userEvent.keyboard('open')
        expect(input.value).toBe('open')
    } finally {
        root.style.fontSize = initialSize
    }
})

it('窄栏放大字号时长成员名称和搜索提示完整换行，说明使用整行宽度', async () => {
    const root = document.documentElement
    const initialSize = root.style.fontSize
    const name = 'aria-activedescendant'
    const query = 'ariaActiveDescendantDefaultMissingExample'
    try {
        root.style.fontSize = `${LARGE_FONT_SIZE}px`
        await mountApi({ width: NARROW_PANEL_WIDTH, height: window.innerHeight }, buttonData as ApiGroup)
        const panel = host.querySelector<HTMLElement>('.component-api-root')!
        const input = panel.querySelector('input')!
        await userEvent.fill(input, name)
        const member = panel.querySelector<HTMLElement>('.component-api-member-name')!
        const description = panel.querySelector<HTMLElement>('.component-api-description-content')!
        expect(member.textContent).toBe(name)
        expect(member.scrollWidth).toBeLessThanOrEqual(member.clientWidth)
        expect(description.getBoundingClientRect().left).toBe(member.getBoundingClientRect().left)
        await userEvent.fill(input, query)
        const message = panel.querySelector<HTMLElement>('[role="status"] p')!
        expect(message.textContent).toContain(query)
        expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth)
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    } finally {
        root.style.fontSize = initialSize
    }
})

it('清空筛选会恢复全部组件和分类，切换全部分类则保留查询词', async () => {
    await mountApi({ width: NARROW_PANEL_WIDTH, height: window.innerHeight }, selectData as ApiGroup)
    const input = host.querySelector('input')!
    const trigger = host.querySelector<HTMLButtonElement>('.component-api-select-trigger')!
    const categories = () => [...host.querySelectorAll<HTMLButtonElement>('.component-api-category-button')]
    const emptyAction = () => host.querySelector<HTMLButtonElement>('div[role="status"] button')!
    await userEvent.click(trigger)
    await userEvent.click(page.getByRole('option', { name: 'SelectScrollDownButton' }))
    const label = trigger.querySelector('span')!
    expect(label.textContent).toBe('SelectScrollDownButton')
    const firstWord = document.createRange()
    firstWord.selectNodeContents(label)
    firstWord.setEndBefore(label.querySelector('wbr')!)
    expect(firstWord.toString()).toBe('Select')
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
    expect(label.scrollHeight).toBeLessThanOrEqual(label.clientHeight)
    await userEvent.click(categories()[1])
    await userEvent.fill(input, '未知成员')
    await userEvent.click(emptyAction())
    await expect.element(input).toHaveFocus()
    await expect.element(trigger).toHaveTextContent('全部组件')
    expect(categories()[0].getAttribute('aria-pressed')).toBe('true')
    expect(input.value).toBe('')

    const query = 'modelValue'
    await userEvent.fill(input, query)
    const empty = categories().find(button => button.querySelector('.component-api-category-count')?.textContent === '0')!
    await userEvent.click(empty)
    await userEvent.click(emptyAction())
    await expect.element(categories()[0]).toHaveFocus()
    expect(categories()[0].getAttribute('aria-pressed')).toBe('true')
    expect(input.value).toBe(query)
})

describe.each(viewports)('API 分类栏：$name', viewport => {
    it('分类与折叠按钮按下时保持几何位置，并复用面板分隔线', async () => {
        await mountApi(viewport)

        const toggle = host.querySelector<HTMLButtonElement>('.component-api-kind-toggle')!
        const before = toggle.getBoundingClientRect()
        const pressed = await getPressedBounds(toggle)
        expect(pressed.active).toBe(true)
        expect(pressed.bounds.x).toBe(before.x)
        expect(pressed.bounds.y).toBe(before.y)
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        await userEvent.keyboard('[Space]')
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        const border = getComputedStyle(toggle)
        expect(Number.parseFloat(border.borderTopWidth)).toBe(0)
        expect(Number.parseFloat(border.borderLeftWidth)).toBe(0)
        expect(Number.parseFloat(border.borderRightWidth)).toBe(0)
        expect(Number.parseFloat(border.borderBottomWidth)).toBeGreaterThan(0)
        const kinds = [...host.querySelectorAll<HTMLElement>('.component-api-kind')]
        expect(Number.parseFloat(getComputedStyle(kinds[0]).borderTopWidth)).toBe(0)
        for (const kind of kinds.slice(1)) {
            expect(Number.parseFloat(getComputedStyle(kind).borderTopWidth)).toBeGreaterThan(0)
        }

        const category = host.querySelector<HTMLButtonElement>('.component-api-category-button')!
        const categoryBefore = category.getBoundingClientRect()
        const categoryPressed = await getPressedBounds(category)
        expect(categoryPressed.active).toBe(true)
        expect(categoryPressed.bounds.x).toBe(categoryBefore.x)
        expect(categoryPressed.bounds.y).toBe(categoryBefore.y)
    })

    it('深浅色下使用常驻色块建立标题层级，并保持悬停文字对比度', async () => {
        await mountApi(viewport)
        const toggle = host.querySelector<HTMLButtonElement>('.component-api-kind-toggle')!
        const toolbar = host.querySelector<HTMLElement>('.component-api-controls')!
        const heading = host.querySelector<HTMLElement>('.component-api-table thead')!
        const count = toggle.querySelector<HTMLElement>('.component-api-kind-count')!

        for (const dark of [false, true]) {
            document.documentElement.classList.toggle('dark', dark)
            await userEvent.hover(toolbar)
            toggle.getAnimations().forEach(animation => animation.finish())
            const reference = document.createElement('span')
            reference.style.backgroundColor = 'var(--brutal-secondary)'
            reference.style.color = 'var(--brutal-secondary-foreground)'
            host.append(reference)
            const expectedBackground = getComputedStyle(reference).backgroundColor
            const expectedForeground = getComputedStyle(reference).color
            reference.remove()

            const style = getComputedStyle(toggle)
            expect(style.backgroundColor).toBe(expectedBackground)
            expect(style.color).toBe(expectedForeground)
            expect(style.backgroundColor).not.toBe(getComputedStyle(toolbar).backgroundColor)
            expect(getComputedStyle(heading).backgroundColor).toBe(getComputedStyle(toolbar).backgroundColor)
            expect(Number(style.fontWeight)).toBeGreaterThan(Number(getComputedStyle(toolbar.querySelector('label')!).fontWeight))
            expect(Number.parseFloat(getComputedStyle(count).fontSize)).toBeLessThan(Number.parseFloat(style.fontSize))
            expect(calculateContrastRatio(style.backgroundColor, style.color)).toBeGreaterThanOrEqual(MINIMUM_TEXT_CONTRAST)

            const before = toggle.getBoundingClientRect()
            await userEvent.hover(toggle)
            toggle.getAnimations().forEach(animation => animation.finish())
            const hovered = getComputedStyle(toggle)
            expect(hovered.color).toBe(expectedForeground)
            expect(calculateContrastRatio(resolveCssColor(hovered.backgroundColor), hovered.color)).toBeGreaterThanOrEqual(MINIMUM_TEXT_CONTRAST)
            expect(toggle.getBoundingClientRect().x).toBe(before.x)
            expect(toggle.getBoundingClientRect().y).toBe(before.y)
        }
    })
})
