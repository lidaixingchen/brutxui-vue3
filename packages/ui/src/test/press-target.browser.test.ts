import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { mount } from './browser-mount'
import BreadcrumbLink from '@/components/breadcrumb/BreadcrumbLink.vue'
import Button from '@/components/button/Button.vue'
import Calendar from '@/components/calendar/Calendar.vue'
import Cascader from '@/components/cascader/Cascader.vue'
import ColorPicker from '@/components/color-picker/ColorPicker.vue'
import Combobox from '@/components/combobox/Combobox.vue'
import Card from '@/components/card/Card.vue'
import YearPickerPanel from '@/components/date-picker/YearPickerPanel.vue'
import MonthPickerPanel from '@/components/date-picker/MonthPickerPanel.vue'
import DatePickerPanel from '@/components/date-picker/DatePickerPanel.vue'
import DatePicker from '@/components/date-picker/DatePicker.vue'
import Input from '@/components/input/Input.vue'
import Select from '@/components/select/Select.vue'
import GlitchText from '@/components/glitch-text/GlitchText.vue'
import Toggle from '@/components/toggle/Toggle.vue'
import ToggleGroup from '@/components/toggle-group/ToggleGroup.vue'
import ToggleGroupItem from '@/components/toggle-group/ToggleGroupItem.vue'
import '../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | undefined
const host = { width: '20rem', margin: '3rem' }
const options = [{ value: 'review', label: '审核' }]
const combo = '[role="combobox"]'

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

async function settle() {
    await Promise.all(wrapper!.element.getAnimations({ subtree: true })
        .filter(animation => animation instanceof CSSTransition)
        .map(animation => animation.finished))
}

function pauseMovement(target: HTMLElement, progress: number) {
    const moves = target.getAnimations({ subtree: true }).filter(animation =>
        animation instanceof CSSTransition && ['translate', 'transform'].includes(animation.transitionProperty))
    expect(moves.length).toBeGreaterThan(0)
    for (const animation of moves) {
        animation.pause()
        animation.currentTime = Number(animation.effect!.getComputedTiming().duration) * progress
    }
}

async function moveToPoint(x: number, y: number) {
    const container = wrapper!.element as HTMLElement
    const origin = container.getBoundingClientRect()
    await userEvent.hover(container, { force: true, position: { x: x - origin.left, y: y - origin.top } })
}

describe('实体控件的按压范围', () => {
    it.each([
        ['文本输入', () => h(Input), 'input'],
        ['单选框', () => h(Select, { options, open: false }), combo],
        ['可清除的单选框', () => h(Select, { options, open: false, clearable: true, modelValue: options[0]!.value }), combo],
        ['组合框', () => h(Combobox, { options, open: false }), combo],
        ['级联触发器', () => h(Cascader, { options, open: false }), combo],
        ['日期触发器', () => h(DatePicker, { open: false }), combo],
        ['颜色触发器', () => h(ColorPicker, { open: false }), combo],
    ] as const)('%s 贴边放置时悬停、聚焦与按压均保持容器宽度', async (_, render, selector) => {
        wrapper = mount({ render: () => h('div', { style: { ...host, paddingBlock: '1rem', overflow: 'auto' } }, [render()]) })
        const box = wrapper.element
        const field = box.querySelector<HTMLElement>(selector)!
        const expectWidth = () => expect(box.scrollWidth).toBe(box.clientWidth)
        for (const dir of ['rtl', 'ltr']) {
            box.setAttribute('dir', dir)
            await userEvent.hover(field)
            await settle()
            expectWidth()
            field.focus()
            await settle()
            expectWidth()
            await commands.pressPrimaryPointer()
            try {
                await settle()
                expectWidth()
            } finally {
                await commands.releasePrimaryPointer()
            }
            field.blur()
        }
    })

    it.each([
        ['主按钮', () => h(Button, { variant: 'primary' }, () => '提交'), 'button'],
        ['多层投影', () => h(Button, { flair: 'stacked' }, () => '购买'), 'button'],
        ['故障效果', () => h(Button, { effect: 'glitch', glitchTrigger: 'click' }, () => '确认'), 'button'],
        ['票券按钮', () => h(Button, { flair: 'ticket' }, () => '兑换'), 'button'],
        ['故障文字', () => h(GlitchText, { trigger: 'click', text: '激活' }), '[role="button"]'],
        ['面包屑', () => h(BreadcrumbLink, { href: '#' }, () => '返回'), 'a'],
        ['交互卡片', () => h(Card, { variant: 'interactive' }, () => '查看账单'), '.cursor-pointer'],
        ['年份格', () => h(YearPickerPanel), '[role="gridcell"]'],
        ['月份格', () => h(MonthPickerPanel), '[role="gridcell"]'],
        ['日期格', () => h(DatePickerPanel), '.vc-day:not(.is-not-in-month) .vc-day-content'],
        ['翻月按钮', () => h(Calendar), '.vc-next'],
        ['日期触发器', () => h(DatePicker), combo],
        ['颜色触发器', () => h(ColorPicker), combo],
        ['级联触发器', () => h(Cascader, { options }), combo],
        ['组合框', () => h(Combobox, { options }), combo],
    ] as const)('%s 在上边缘原地松开时只激活一次', async (_, render, selector) => {
        wrapper = mount({ render: () => h('div', { style: host }, [render()]) })
        await vi.waitFor(() => expect(wrapper!.element.querySelector(selector)).not.toBeNull())
        const target = wrapper.element.querySelector<HTMLElement>(selector)!
        target.dataset.testid = 'press-surface'
        const surface = page.getByTestId('press-surface')
        const click = vi.fn()
        target.addEventListener('click', click)
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
        await userEvent.hover(surface)
        await settle()
        const box = target.getBoundingClientRect()
        const x = box.width / 2
        const border = Number.parseFloat(getComputedStyle(target).borderTopWidth)
        const inset = border ? 0 : 1
        const y = border + inset
        await userEvent.hover(surface, { position: { x, y: inset } })
        await commands.pressPrimaryPointer()
        try {
            await settle()
            expect(target.contains(document.elementFromPoint(box.left + x, box.top + y))).toBe(true)
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(click).toHaveBeenCalledOnce()
    })

    it.each([
        ['多层投影', () => h(Button, { flair: 'stacked' }, () => '确认'), 'button'],
        ['翻月箭头', () => h(Calendar), '.vc-next'],
    ] as const)('%s 位移过渡中两处对角仍在点击面内', async (_, render, selector) => {
        wrapper = mount({ render: () => h('div', { style: host }, [render()]) })
        await vi.waitFor(() => expect(wrapper!.element.querySelector(selector)).not.toBeNull())
        const button = wrapper.element.querySelector<HTMLElement>(selector)!
        await userEvent.hover(button)
        await settle()
        const { top, right, bottom, left } = button.getBoundingClientRect()
        const edge = Number.parseFloat(getComputedStyle(button).borderTopWidth) / 2
        await commands.pressPrimaryPointer()
        try {
            for (const progress of [0.25, 0.5, 0.75]) {
                pauseMovement(button, progress)
                expect(button.contains(document.elementFromPoint(right - edge, top + edge))).toBe(true)
                expect(button.contains(document.elementFromPoint(left + edge, bottom - edge))).toBe(true)
            }
        } finally {
            await commands.releasePrimaryPointer()
        }
    })

    it('按压初段移至紧邻按钮松手会取消原操作', async () => {
        const click = vi.fn()
        wrapper = mount({ render: () => h('div', { style: { ...host, display: 'flex' } }, [
            h(Button, { onClick: click }, () => '取消'),
            h(Button, { onClick: click }, () => '提交'),
        ]) })
        const [left, right] = wrapper.element.querySelectorAll('button')
        await userEvent.hover(right!)
        await settle()
        const bounds = left!.getBoundingClientRect()
        const gap = Number.parseFloat(getComputedStyle(right!).getPropertyValue('--brutal-shadow-offset-x'))
        await commands.pressPrimaryPointer()
        try {
            pauseMovement(right!, 0)
            await moveToPoint(bounds.right - gap, bounds.top + bounds.height / 2)
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(click).not.toHaveBeenCalled()
    })

    it('保持按下的切换按钮只响应可见范围内的点击', async () => {
        wrapper = mount({ render: () => h('div', { style: host }, [
            h(Toggle, { modelValue: true }, () => '强调'),
        ]) })
        const target = wrapper.element.querySelector('button')!
        await userEvent.hover(target)
        await settle()
        const bounds = target.getBoundingClientRect()
        const outside = 1
        expect(target.contains(document.elementFromPoint(bounds.right + outside, bounds.top + bounds.height / 2))).toBe(false)
        await commands.pressPrimaryPointer()
        try {
            await settle()
            expect(target.contains(document.elementFromPoint(bounds.left - outside, bounds.top + bounds.height / 2))).toBe(false)
        } finally {
            await commands.releasePrimaryPointer()
        }
    })

    it.each([
        ['故障按钮', () => h(Button, { effect: 'glitch', glitchTrigger: 'click' }, () => '保存'), 'button'],
        ['故障文字', () => h(GlitchText, { trigger: 'click', text: '确认' }), '[role="button"]'],
        ['带装饰的可点击卡片', () => h(Card, { interactive: true, deco: 'hud' }, () => '账单'), '[role="button"]'],
    ] as const)('%s 的静止底边在抬起后仍然可点', async (_, render, selector) => {
        wrapper = mount({ render: () => h('div', { style: host }, [render()]) })
        const target = wrapper.element.querySelector<HTMLElement>(selector)!
        const click = vi.fn()
        target.addEventListener('click', click)
        const bounds = target.getBoundingClientRect()
        const x = bounds.left + bounds.width / 2
        const y = bounds.bottom - 1
        await moveToPoint(x, y)
        await settle()
        expect(target.contains(document.elementFromPoint(x, y))).toBe(true)
        await commands.pressPrimaryPointer()
        try {
            await settle()
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(click).toHaveBeenCalledOnce()
    })

    it('拖出按钮后松开可取消操作', async () => {
        const click = vi.fn()
        wrapper = mount({ render: () => h('div', { style: host }, [
            h(Button, { onClick: click }, () => '提交'),
            h('div', { class: 'p-6' }, '留白'),
        ]) })
        const target = wrapper.element.querySelector('button')!
        await userEvent.hover(target)
        await settle()
        await commands.pressPrimaryPointer()
        try {
            await settle()
            await userEvent.hover(wrapper.element.lastElementChild!)
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(click).not.toHaveBeenCalled()
    })

    it('组合框松开后按稳定的触发器宽度定位选项面板', async () => {
        wrapper = mount({ render: () => h('div', { style: host }, [h(Combobox, { options })]) })
        const trigger = wrapper.element.querySelector<HTMLElement>(combo)!
        await userEvent.hover(trigger)
        await settle()
        await commands.pressPrimaryPointer()
        try {
            await settle()
        } finally {
            await commands.releasePrimaryPointer()
        }
        const panel = page.getByRole('dialog')
        await expect.element(panel).toBeVisible()
        const transitions = getComputedStyle(trigger).transitionProperty.split(/,\s*/)
        expect(transitions.filter(property => ['all', 'transform', 'translate'].includes(property))).toEqual([])
        await expect.poll(() => getComputedStyle(panel.element()).width).toBe(getComputedStyle(trigger).width)
        await expect.element(page.getByRole('searchbox')).toHaveFocus()
    })

    it.each(['独立按钮', '按钮组'] as const)('%s 从悬停进入按住状态时即刻盖住投影', async (label) => {
        wrapper = mount({ render: () => h('div', { style: host }, [
            label === '独立按钮'
                ? h(Toggle, {}, () => '加粗')
                : h(ToggleGroup, { type: 'single' }, () => h(ToggleGroupItem, { value: 'center' }, () => '居中')),
        ]) })
        const target = wrapper.element.querySelector('button')!
        await userEvent.hover(target)
        await settle()
        const lifted = target.getBoundingClientRect()
        await commands.pressPrimaryPointer()
        try {
            await settle()
            expect(target.getAttribute('data-state')).toBe('off')
            expect(target.getBoundingClientRect().top).toBeGreaterThan(lifted.top)
            expect(target.getBoundingClientRect().left).toBeGreaterThan(lifted.left)
        } finally {
            await commands.releasePrimaryPointer()
        }
        await expect.element(target).toHaveAttribute('data-state', 'on')
    })
})
