import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { mount } from '@/test/browser-mount'
import SelectTestFixture from '@/test/fixtures/SelectTestFixture.vue'
import Select from './Select.vue'
import SelectContent from './SelectContent.vue'
import SelectItem from './SelectItem.vue'
import SelectTrigger from './SelectTrigger.vue'
import '../../../dist/styles.css'

let mounted: ReturnType<typeof mount> | undefined
const LONG_LIST_LENGTH = 36
const SHORT_VIEWPORT = { width: 740, height: 320 }
const DEFAULT_VIEWPORT = { width: innerWidth, height: innerHeight }
const originalFontSize = document.documentElement.style.fontSize
const options = Array.from({ length: LONG_LIST_LENGTH }, (_, index) => ({
    label: `选项 ${index + 1}`,
    value: String(index),
}))

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(async () => {
    mounted?.unmount()
    mounted = undefined
    document.documentElement.style.fontSize = originalFontSize
    if (innerWidth !== DEFAULT_VIEWPORT.width || innerHeight !== DEFAULT_VIEWPORT.height) {
        await page.viewport(DEFAULT_VIEWPORT.width, DEFAULT_VIEWPORT.height)
    }
})

function pressKey(key: string) {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

describe('Select 连续按键', () => {
    it('横屏放大字号时在两个滚动箭头之间仍能读完当前选项', async () => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        document.documentElement.style.fontSize = '24px'
        const current = options[Math.floor(options.length / 2)]
        mounted = mount(defineComponent(() => () => h('div', {
            style: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center' },
        }, [h(Select, { options, modelValue: current.value })])))
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const selected = page.getByRole('option', { name: current.label })
        await expect.element(selected).toHaveFocus()
        const row = selected.element()
        const viewport = row.closest('[data-reka-select-viewport]')!
        await expect.poll(() => {
            const bounds = viewport.getBoundingClientRect()
            const item = row.getBoundingClientRect()
            return item.top >= bounds.top && item.bottom <= bounds.bottom
        }).toBe(true)
    })

    it.each(['popper', 'item-aligned'] as const)('%s 跳到长列表末项后滚动箭头仍为焦点行留出完整空间', async position => {
        mounted = mount(Select, { props: { position, options, modelValue: options[0].value } })
        const trigger = page.getByRole('combobox', { includeHidden: true })
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const first = page.getByRole('option', { name: options[0].label, exact: true })
        const last = page.getByRole('option', { name: options.at(-1)!.label })
        await expect.element(first).toHaveFocus()
        const viewport = first.element().closest('[data-reka-select-viewport]')!
        await expect.poll(() => viewport.scrollHeight > viewport.clientHeight).toBe(true)
        for (const key of ['End', 'Home', 'End']) {
            const target = key === 'End' ? last : first
            await userEvent.keyboard(`{${key}}`)
            await expect.element(target).toHaveFocus()
            await expect.poll(() => {
                const row = target.element()
                const bounds = viewport.getBoundingClientRect()
                const { top, bottom, left, width, height } = row.getBoundingClientRect()
                return {
                    top: Math.max(bounds.top - top, 0),
                    bottom: Math.max(bottom - bounds.bottom, 0),
                    hit: row.contains(document.elementFromPoint(left + width / 2, top + height / 2)),
                }
            }).toEqual({ top: 0, bottom: 0, hit: true })
        }
        await userEvent.keyboard('{Enter}')
        await expect.element(trigger).toHaveTextContent(options.at(-1)!.label)
        await expect.element(trigger).toHaveFocus()
    })

    it('方向键跨过禁用项后立即确认当前焦点项', async () => {
        mounted = mount(SelectTestFixture)
        const trigger = page.getByRole('combobox', { includeHidden: true })
        ;(trigger.element() as HTMLElement).focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: 'Apple' })).toHaveFocus()
        pressKey('ArrowDown')
        pressKey('Enter')
        await expect.element(trigger).toHaveFocus()
        await expect.element(trigger).toHaveTextContent('Cherry')
    })

    it('首尾和连续方向键按顺序生效，保留内容区对按键的处理', async () => {
        const onKeydown = vi.fn((event: KeyboardEvent) => {
            if (event.key === 'Home') event.preventDefault()
        })
        const cities = ['杭州', '上海', '宁波']
        mounted = mount(defineComponent(() => () => h(Select, {}, () => [
            h(SelectTrigger, {}, () => '城市'),
            h(SelectContent, { onKeydown }, () => cities.map(city =>
                h(SelectItem, { value: city }, () => city))),
        ])))
        const trigger = page.getByRole('combobox', { includeHidden: true })
        ;(trigger.element() as HTMLElement).focus()
        await userEvent.keyboard('{Enter}')
        const option = (name: string) => page.getByRole('option', { name })
        await expect.element(option('杭州')).toHaveFocus()
        pressKey('End')
        pressKey('ArrowDown')
        pressKey('ArrowUp')
        pressKey('Home')
        expect(document.activeElement).toBe(option('上海').element())
        expect(onKeydown).toHaveBeenCalledTimes(4)
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    })
})
