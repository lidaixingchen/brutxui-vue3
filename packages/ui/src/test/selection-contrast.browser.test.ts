import { afterEach, beforeEach, expect, it } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import Stepper from '@/components/stepper/Stepper.vue'
import Tabs from '@/components/tabs/Tabs.vue'
import Toggle from '@/components/toggle/Toggle.vue'
import ToggleGroup from '@/components/toggle-group/ToggleGroup.vue'
import ToggleGroupItem from '@/components/toggle-group/ToggleGroupItem.vue'
import { mount } from './browser-mount'
import '../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | undefined

function setMedia(features: { name: string, value: string }[]) {
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    return session.send('Emulation.setEmulatedMedia', { features })
}

beforeEach(() => setMedia([
    { name: 'forced-colors', value: 'active' },
    { name: 'prefers-reduced-motion', value: 'reduce' },
]))

afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    await setMedia([])
})

function assertSelection(selected: Element, idle: Element) {
    const active = getComputedStyle(selected)
    const rest = getComputedStyle(idle)
    expect(active.forcedColorAdjust).toBe('none')
    expect(active.backgroundColor).not.toBe(rest.backgroundColor)
    expect(active.color).not.toBe(rest.color)
    expect(active.boxShadow).toBe('none')
}

const tabs = [{ value: 'profile', label: '资料' }, { value: 'privacy', label: '隐私' }]

it('标签页激活与键盘焦点分别可辨', async () => {
    wrapper = mount(Tabs, { props: { tabs, defaultValue: tabs[0].value } })
    const [first, last] = wrapper.element.querySelectorAll<HTMLElement>('[role="tab"]')
    assertSelection(first, last)
    first.focus()
    await userEvent.keyboard('[ArrowRight]')
    await expect.element(last).toHaveAttribute('aria-selected', 'true')
    assertSelection(last, first)
    expect(getComputedStyle(last).outlineStyle).toBe('solid')
    expect(getComputedStyle(last).outlineColor).not.toBe('rgba(0, 0, 0, 0)')
})

it.each(['single', 'multiple'] as const)('切换按钮和 %s 按钮组在焦点移走后仍突出选中项', async type => {
    wrapper = mount({
        render: () => h('div', [
            h(Toggle, {}, () => '置顶'),
            h(ToggleGroup, { type, variant: 'outline' }, () => tabs.map(tab =>
                h(ToggleGroupItem, { value: tab.value }, () => tab.label))),
        ]),
    })
    const [toggle, choice, idle] = wrapper.element.querySelectorAll<HTMLElement>('[aria-pressed]')
    toggle.focus()
    await userEvent.keyboard('[Space]')
    choice.focus()
    await userEvent.keyboard('[Space]')
    idle.focus()
    assertSelection(toggle, idle)
    assertSelection(choice, idle)
})

it.each([true, false])('步骤条 clickable=%s 时突出当前步骤和已完成的连接线', async (clickable) => {
    const active = ref(1)
    const steps = ['核对', '提交', '完成'].map(title => ({ id: title, title }))
    wrapper = mount({ render: () => h(Stepper, { steps, clickable, modelValue: active.value }) })
    const [first, second, last] = wrapper.element.querySelectorAll<HTMLElement>('[data-step-dot]')
    const [done, pending] = wrapper.element.querySelectorAll('[data-step-connector]')
    assertSelection(second, last)
    expect(getComputedStyle(done).backgroundColor).not.toBe(getComputedStyle(pending).backgroundColor)
    active.value = 0
    await expect.element(first).toHaveAttribute('data-step-dot', 'active')
    assertSelection(first, second)
})
