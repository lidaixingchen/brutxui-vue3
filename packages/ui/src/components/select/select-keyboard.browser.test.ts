import { afterEach, describe, expect, it, vi } from 'vitest'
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

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function pressKey(key: string) {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

describe('Select 连续按键', () => {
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
