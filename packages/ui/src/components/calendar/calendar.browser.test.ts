import { afterEach, describe, expect, it, vi } from 'vitest'
import { cdp, commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import '../../../dist/styles.css'
import DatePickerPanel from '../date-picker/DatePickerPanel.vue'
import Calendar from './Calendar.vue'

const CONTAINER_WIDTH = 234
const WEEKDAY_COUNT = 7
let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('Calendar narrow layout', () => {
    it.each([false, true])('keeps every weekday visible when disabled is %s', async (disabled) => {
        wrapper = mount(defineComponent({
            setup: () => () => h('div', {
                style: { width: `${CONTAINER_WIDTH}px`, display: 'flex', justifyContent: 'center' },
            }, [h(Calendar, { disabled })]),
        }))

        await vi.waitFor(() => {
            expect(wrapper!.element.querySelectorAll('.vc-weekday')).toHaveLength(WEEKDAY_COUNT)
        })

        const container = wrapper.element.getBoundingClientRect()
        const calendar = wrapper.element.querySelector('.brutx-calendar')!
        const bounds = calendar.getBoundingClientRect()
        const weekdays = Array.from(calendar.querySelectorAll('.vc-weekday'))

        expect(bounds.left).toBeGreaterThanOrEqual(container.left)
        expect(bounds.right).toBeLessThanOrEqual(container.right)
        for (const weekday of weekdays) {
            const day = weekday.getBoundingClientRect()
            expect(day.left).toBeGreaterThanOrEqual(bounds.left)
            expect(day.right).toBeLessThanOrEqual(bounds.right)
        }
    })

    it('卡片日历只在事件所属月份渲染事件并扩展行高', async () => {
        const date = new Date(2031, 8, 30)
        const nextMonth = new Date(2031, 9, 1)
        const events = ref<{ date: Date; title: string }[]>([])
        const renderer = vi.fn(() => () => h('span', '预约'))
        wrapper = mount(defineComponent({
            setup: () => () => h(Calendar, {
                mode: 'card',
                modelValue: date,
                locale: en.code,
                events: events.value,
                eventRenderer: renderer,
            }),
        }))

        const current = () => wrapper!.element.querySelector('.vc-day.in-month.day-30')
        await expect.poll(() => current()?.textContent?.trim()).toBe('30')
        const height = current()!.getBoundingClientRect().height
        events.value = ['会议', '午餐', '复审'].map(title => ({ date: nextMonth, title }))
        await nextTick()
        expect(renderer).not.toHaveBeenCalled()
        expect(current()!.getBoundingClientRect().height).toBe(height)

        await userEvent.click(wrapper.element.querySelector<HTMLButtonElement>('.vc-next')!)
        const eventsOnFirst = () => wrapper!.element.querySelector('.vc-day.in-month.day-1 [data-testid="calendar-event-list"]')
        await expect.poll(() => eventsOnFirst()?.childElementCount).toBe(events.value.length)
        expect(renderer).toHaveBeenCalledWith(events.value[0])
    })

    it('keeps the month toolbar in place when scrolling card events into view', async () => {
        const date = new Date(2026, 10, 22)
        const eventTitle = '用户权限季度人工审核'
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { width: `${CONTAINER_WIDTH}px` } }, [
                h(Calendar, { mode: 'card', modelValue: date, events: [{ date, title: eventTitle }] }),
            ]),
        }))
        const selector = '[data-testid="calendar-card-event-badge"]'
        await vi.waitFor(() => {
            expect(wrapper!.element.querySelector(selector)).not.toBeNull()
        })

        const weeks = wrapper.element.querySelector<HTMLElement>('.vc-weeks')!
        const title = wrapper.element.querySelector<HTMLElement>('.vc-title')!
        const badge = weeks.querySelector<HTMLElement>(selector)!
        const toolbarLeft = title.getBoundingClientRect().left
        expect(weeks.scrollWidth).toBeGreaterThan(weeks.clientWidth)
        weeks.scrollLeft = weeks.scrollWidth

        const range = document.createRange()
        range.selectNodeContents(badge)
        const lines = Array.from(range.getClientRects())
        expect(badge.textContent?.trim()).toBe(eventTitle)
        expect(badge.scrollWidth).toBeLessThanOrEqual(badge.clientWidth)
        expect(lines.length).toBeGreaterThan(1)
        for (const line of lines) {
            expect(line.left).toBeGreaterThanOrEqual(weeks.getBoundingClientRect().left)
            expect(line.right).toBeLessThanOrEqual(weeks.getBoundingClientRect().right)
        }
        expect(title.getBoundingClientRect().left).toBe(toolbarLeft)
    })

    it('选中日程卡片时底色覆盖日期和事件，日期在同一行内对齐', async () => {
        const start = new Date(2026, 4, 8)
        const end = new Date(2026, 4, 15)
        wrapper = mount(defineComponent({
            render: () => h('div', { class: 'dark' }, [
                h(Calendar, {
                    mode: 'card',
                    isRange: true,
                    modelValue: [start, end],
                    events: [{ date: start, title: '设计复审' }],
                }),
            ]),
        }))
        const cell = (day: number) => wrapper!.element.querySelector<HTMLElement>(`.vc-day.day-${day}.in-month`)!
        await vi.waitFor(() => expect(cell(start.getDate())?.querySelector('.brutal-selected')).toBeTruthy())
        const first = cell(start.getDate())
        const next = cell(start.getDate() + 1)
        const top = (date: HTMLElement) => date.querySelector('.vc-day-content span')!.getBoundingClientRect().top
        expect(top(first)).toBeCloseTo(top(next), 0)
        for (const date of [first, next, cell(end.getDate())]) {
            const box = date.getBoundingClientRect()
            const fills = Array.from(date.querySelectorAll('.brutal-selected'), el => el.getBoundingClientRect())
            expect(fills.some(rect => rect.width >= box.width && rect.height >= box.height)).toBe(true)
        }
    })
})

const displayDate = new Date(2026, 11, 15)
const monthTitle = () => document.querySelector('.vc-pane-layout:not([class*="-leave-active"]) .vc-title')?.textContent?.trim()

describe('Calendar navigation', () => {
    it('names the arrows, shows Tab focus, and moves one month per keyboard activation', async () => {
        wrapper = mount(defineComponent({
            setup() {
                return () => h('div', [
                    h('button', 'Before calendar'),
                    h(Calendar, { modelValue: displayDate, locale: en.code }),
                    h('button', 'After calendar'),
                ])
            },
        }))

        await expect.poll(monthTitle).toBe('December 2026')
        const previous = page.getByRole('button', { name: 'Previous month', exact: true })
        const next = page.getByRole('button', { name: 'Next month', exact: true })
        await expect.element(previous).toBeVisible()
        const arrow = previous.element()
        const idleShadow = getComputedStyle(arrow).boxShadow
        await page.getByRole('button', { name: 'Before calendar' }).click()
        await userEvent.tab()
        await expect.element(previous).toHaveFocus()
        expect(getComputedStyle(arrow).boxShadow).not.toBe(idleShadow)
        const session = cdp() as unknown as {
            send(method: string, params: Record<string, unknown>): Promise<unknown>
        }
        await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
        try {
            expect(getComputedStyle(arrow).outlineStyle).toBe('solid')
            expect(getComputedStyle(arrow).outlineWidth).toBe('2px')
        } finally {
            await session.send('Emulation.setEmulatedMedia', { features: [] })
        }

        await userEvent.keyboard('{Enter}')
        await expect.poll(monthTitle).toBe('November 2026')
        await userEvent.tab()
        await expect.element(next).toHaveFocus()
        await userEvent.keyboard('[Space]')
        await expect.poll(monthTitle).toBe('December 2026')
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: 'December 2026' })).toHaveFocus()
        await userEvent.tab()
        expect(document.activeElement?.matches('.vc-day-content')).toBe(true)
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: 'After calendar' })).toHaveFocus()
    })

    it('skips the disabled calendar and restores controls after enabling it', async () => {
        const disabled = ref(true)
        wrapper = mount(defineComponent({
            setup() {
                provideLocale(en)
                return () => h('div', [
                    h('button', 'Before calendar'),
                    h(Calendar, { modelValue: displayDate, disabled: disabled.value }),
                    h('button', 'After calendar'),
                ])
            },
        }))

        await expect.poll(monthTitle).toBe('December 2026')
        const before = page.getByRole('button', { name: 'Before calendar' })
        const after = page.getByRole('button', { name: 'After calendar' })
        await before.click()
        await userEvent.tab()
        await expect.element(after).toHaveFocus()
        document.querySelector<HTMLButtonElement>('.vc-prev')!.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(after).toHaveFocus()
        expect(monthTitle()).toBe('December 2026')

        disabled.value = false
        await nextTick()
        await before.click()
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: 'Previous month' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        await expect.poll(monthTitle).toBe('November 2026')
    })

    it('禁用日历在高对比度下保留选中标记和分组语义', async () => {
        wrapper = mount(Calendar, { props: { modelValue: displayDate, disabled: true } })
        const selected = () => wrapper!.element.querySelector<HTMLElement>('.brutal-selected-content')
        await vi.waitFor(() => expect(selected()).toBeTruthy())
        const session = cdp() as unknown as {
            send(method: string, params: Record<string, unknown>): Promise<unknown>
        }
        await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
        try {
            const target = selected()!
            expect(target.getAttribute('role')).toBe('group')
            expect(target.hasAttribute('aria-pressed')).toBe(false)
            const other = wrapper.element.querySelector('.vc-day.in-month .vc-day-content:not(.brutal-selected-content)')!
            await expect.poll(() => getComputedStyle(target).color).not.toBe(getComputedStyle(other).color)
        } finally {
            await session.send('Emulation.setEmulatedMedia', { features: [] })
        }
    })

    it('keeps disabled card dates and event names readable while blocking their controls', async () => {
        const disabled = ref(false)
        const eventTitle = 'Release review'
        const eventAction = 'Open event'
        const activate = vi.fn()
        const update = vi.fn()
        const EventAction = defineComponent({
            setup: () => () => h('a', {
                href: '#event',
                onClick: (event: MouseEvent) => {
                    event.preventDefault()
                    event.stopPropagation()
                    activate()
                },
            }, eventAction),
        })
        wrapper = mount(defineComponent({
            setup() {
                provideLocale(en)
                return () => h('div', { style: { width: `${CONTAINER_WIDTH}px` } }, [
                    h('button', 'Before calendar'),
                    h(Calendar, {
                        mode: 'card',
                        modelValue: displayDate,
                        disabled: disabled.value,
                        events: [{ date: displayDate, title: eventTitle }],
                        eventRenderer: () => EventAction,
                        'onUpdate:modelValue': update,
                    }),
                    h('button', 'After calendar'),
                ])
            },
        }))

        const link = page.getByRole('link', { name: eventAction })
        await expect.element(link).toBeVisible()
        const originalAction = link.element()
        await link.click()
        expect(activate).toHaveBeenCalledTimes(1)
        disabled.value = true
        await nextTick()
        await expect.element(link).not.toBeInTheDocument()
        await expect.element(page.getByRole('button', { name: 'December 2026' })).toBeDisabled()
        const date = page.getByRole('group', { name: /Dec 15, 2026/ })
        await expect.element(date.getByText(eventTitle)).toBeVisible()
        await userEvent.click(date.element().parentElement!)
        expect(update).not.toHaveBeenCalled()
        expect(activate).toHaveBeenCalledTimes(1)

        await page.getByRole('button', { name: 'Before calendar' }).click()
        await userEvent.tab()
        const weeks = wrapper.element.querySelector<HTMLElement>('.vc-weeks')!
        expect(document.activeElement).toBe(weeks)
        weeks.scrollLeft = 0
        await userEvent.keyboard('[ArrowRight]')
        await expect.poll(() => weeks.scrollLeft).toBeGreaterThan(0)
        await userEvent.keyboard('{Enter}')
        expect(monthTitle()).toBe('December 2026')
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: 'After calendar' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(monthTitle()).toBe('December 2026')

        disabled.value = false
        await expect.element(link).toBeVisible()
        expect(link.element()).toBe(originalAction)
        await link.click()
        expect(activate).toHaveBeenCalledTimes(2)
    })

    it('uses custom locale translations for an explicitly French Canadian calendar', async () => {
        const locale = ref(en)
        wrapper = mount(defineComponent({
            setup() {
                provideLocale(locale)
                return () => h(Calendar, { locale: 'fr-CA', modelValue: displayDate })
            },
        }))

        await expect.poll(monthTitle).toMatch(/décembre 2026/i)
        await expect.element(page.getByRole('button', { name: 'Previous month' })).toBeVisible()
        locale.value = {
            ...en,
            code: 'fr-CA',
            calendar: { ...en.calendar, previousMonth: 'Mois précédent', nextMonth: 'Mois suivant' },
        }
        await expect.element(page.getByRole('button', { name: 'Mois précédent' })).toBeVisible()
        await expect.element(page.getByRole('button', { name: 'Mois suivant' })).toBeVisible()
    })

    it.each([
        ['theme-classic', '3px'],
        ['theme-pastel', '2px'],
        ['theme-mono', '4px'],
    ])('uses the %s outline on both calendars during focus and press', async (preset, borderWidth) => {
        wrapper = mount(defineComponent({
            setup() {
                return () => h('div', { class: preset }, [
                    h('button', 'Before calendars'),
                    h(Calendar, { modelValue: displayDate }),
                    h(DatePickerPanel, { modelValue: displayDate, clearable: false }),
                ])
            },
        }))

        const previous = page.getByRole('button', { name: '上一月' })
        const next = page.getByRole('button', { name: '下一月' })
        await expect.poll(() => previous.elements().length).toBe(2)
        await expect.poll(() => next.elements().length).toBe(2)
        await page.getByRole('button', { name: 'Before calendars' }).click()
        for (const arrow of previous.elements() as HTMLButtonElement[]) {
            expect(getComputedStyle(arrow).borderTopWidth).toBe(borderWidth)
            arrow.focus()
            expect(getComputedStyle(arrow).borderTopWidth).toBe(borderWidth)
            await userEvent.hover(arrow)
            await commands.pressPrimaryPointer()
            try {
                await expect.poll(() => arrow.matches(':active')).toBe(true)
                expect(getComputedStyle(arrow).borderTopWidth).toBe(borderWidth)
            } finally {
                await commands.releasePrimaryPointer()
            }
        }
    })
})
