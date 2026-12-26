import { afterEach, describe, expect, it } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { computeAccessibleName } from 'dom-accessibility-api'
import type { CascaderOption, CascaderValue } from './cascader-types'
import Cascader from './Cascader.vue'
import { mount } from '@/test/browser-mount'
import { recordResizeObserverErrors } from '@/test/resize-observer-errors'
import '../../../dist/styles.css'

const initialOptions: CascaderOption[] = [
    { value: '1', label: 'A' },
    { value: 1, label: 'B' },
]

let mounted: ReturnType<typeof mount> | undefined
let originalViewport: { width: number; height: number } | undefined
const originalFont = document.documentElement.style.fontSize
const LANDSCAPE = { width: 640, height: 320 }
const NARROW = { width: 320, height: 620 }
const STATION_COUNT = 20

afterEach(async () => {
    mounted?.unmount()
    mounted = undefined
    document.body.textContent = ''
    document.documentElement.style.fontSize = originalFont
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = undefined
    }
})

function findRow(label: string): HTMLElement {
    const row = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
        .find(option => option.querySelector('[data-slot="cascader-option-label"]')?.textContent?.trim() === label)
    if (!row) throw new Error(`找不到选项行：${label}`)
    return row
}

async function openWithKeyboard(checkboxCount = initialOptions.length) {
    const previousButton = document.createElement('button')
    document.body.prepend(previousButton)
    previousButton.focus()
    await userEvent.tab()
    previousButton.remove()
    const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
    expect(document.activeElement).toBe(trigger)
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => document.querySelectorAll('[role="checkbox"]')).toHaveLength(checkboxCount)
    return trigger
}

async function focusCheckboxWithKeyboard(row: HTMLElement) {
    const checkbox = row.querySelector<HTMLElement>('[role="checkbox"]')!
    if (document.activeElement !== checkbox) await userEvent.tab()
    await expect.poll(() => document.activeElement).toBe(checkbox)
    expect(checkbox.matches(':focus-visible')).toBe(true)
    return checkbox
}

function createFixture(options: Ref<CascaderOption[]>, model = ref<CascaderValue[][]>([])) {
    return defineComponent({
        setup: () => () => h(Cascader, {
            options: options.value,
            multiple: true,
            modelValue: model.value,
            'onUpdate:modelValue': (value) => { model.value = value as CascaderValue[][] },
        }),
    })
}

describe('Cascader 可见焦点身份', () => {
    it.each([false, true])('multiple=%s 时在横屏弹层的可视范围内定位末项', async multiple => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(LANDSCAPE.width, LANDSCAPE.height)
        const children = Array.from({ length: STATION_COUNT }, (_, index) => ({
            value: index + 1, label: `站点${index + 1}`,
        }))
        const options = [{ label: '地区', value: 'region', children }]
        mounted = mount(defineComponent(() => () => h('div', {
            style: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center' },
        }, [h(Cascader, { options, multiple })])))
        const trigger = page.getByRole('combobox').element()
        trigger.focus()
        await userEvent.keyboard('{Enter}{ArrowDown}{ArrowRight}{ArrowUp}')
        const last = findRow(`站点${STATION_COUNT}`)
        expect(trigger.getAttribute('aria-activedescendant')).toBe(last.id)
        const panel = page.getByRole('dialog').element()
        await expect.poll(() => {
            const box = panel.getBoundingClientRect()
            const row = last.getBoundingClientRect()
            return row.top >= box.top && row.bottom <= box.bottom
                && last.contains(document.elementFromPoint(row.x + row.width / 2, row.y + row.height / 2))
        }).toBe(true)
        expect(panel.scrollHeight).toBeLessThanOrEqual(panel.clientHeight)
    })

    it('窄屏大字下短菜单随内容收起，双字选项保持单行', async () => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(NARROW.width, NARROW.height)
        document.documentElement.style.fontSize = '24px'
        const children = [{ label: '明细', value: 'detail' }]
        const options = ['指南', '组件'].map((label, value) => ({ value, label, children }))
        mounted = mount(Cascader, { props: { options, multiple: true } })
        await page.getByRole('combobox').click()
        const list = page.getByRole('listbox').element()
        const last = findRow('组件')
        const name = last.querySelector<HTMLElement>('[data-slot="cascader-option-label"]')!
        await expect.poll(() => name.clientHeight).toBeLessThanOrEqual(Number.parseFloat(getComputedStyle(name).lineHeight))
        const trailing = list.clientHeight - last.offsetTop - last.offsetHeight
        expect(trailing).toBeLessThanOrEqual(Number.parseFloat(getComputedStyle(list).paddingBottom))
    })

    it('弹层向上展开较长子列时，父项保持在指针下方', async () => {
        const children = Array.from({ length: STATION_COUNT }, (_, value) => ({ value, label: `站点${value}` }))
        const options = [{ label: '地区', value: 'area', children }]
        const fixture = createFixture(ref(options))
        mounted = mount(defineComponent(() => () => h('div', {
            style: { position: 'fixed', left: 0, bottom: 0 },
        }, [h(fixture)])))
        const trigger = page.getByRole('combobox')
        await trigger.click()
        const panel = page.getByRole('dialog')
        await expect.element(panel).toHaveAttribute('data-side', 'top')
        await Promise.all(panel.element().getAnimations().map(animation => animation.finished))
        const row = findRow('地区')
        const bounds = row.getBoundingClientRect()
        const hit = () => row.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2))
        await userEvent.hover(row)
        await expect.element(page.getByRole('option', { name: '站点0', exact: true })).toBeVisible()
        await expect.poll(hit).toBe(true)
        await commands.pressPrimaryPointer()
        await commands.releasePrimaryPointer()
        expect(row.querySelector('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('true')
    })

    it.each([
        { multiple: true, checkStrictly: false, dir: 'ltr' },
        { multiple: true, checkStrictly: true, dir: 'rtl' },
        { multiple: false, checkStrictly: true, dir: 'ltr' },
    ])('在窄屏用行尾箭头浏览子列，点选叶子后才写入路径（$dir，multiple=$multiple，checkStrictly=$checkStrictly）', async ({ dir, multiple, checkStrictly }) => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(NARROW.width, NARROW.height)
        document.documentElement.style.fontSize = '24px'
        const options = [{
            label: '地区', value: 'area', children: [{
                label: '街道', value: 'street', children: [{ label: '站点', value: 'station' }],
            }],
        }]
        const changes: (CascaderValue[] | CascaderValue[][])[] = []
        mounted = mount(defineComponent(() => () => h('section', {
            dir, style: { position: 'fixed', bottom: 0, left: '50%', width: '70%', transform: 'translateX(-50%)' },
        }, [h(Cascader, {
            options, multiple, checkStrictly, onChange: value => changes.push(value),
        })])))
        await page.getByRole('combobox').click()
        const panel = page.getByRole('dialog').element()
        await Promise.all(panel.getAnimations().map(animation => animation.finished))
        for (const label of ['地区', '街道']) {
            const arrow = findRow(label).querySelector('svg.lucide-chevron-right')!
            const box = arrow.getBoundingClientRect()
            await userEvent.hover(arrow)
            await new Promise(resolve => requestAnimationFrame(resolve))
            const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
            expect(target?.closest('[data-slot="cascader-expand"]')?.contains(arrow)).toBe(true)
            await commands.pressPrimaryPointer()
            await commands.releasePrimaryPointer()
            expect(changes).toEqual([])
        }
        const leaf = findRow('站点')
        await expect.poll(() => {
            const r = leaf.getBoundingClientRect()
            return leaf.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }).toBe(true)
        await userEvent.click(leaf)
        const path = ['area', 'street', 'station']
        expect(changes).toEqual([multiple ? [path] : path])
    })

    it('点击箭头或选项后可以继续用方向键选择，复选框保留独立焦点', async () => {
        const options = ref<CascaderOption[]>([{ label: '地址', value: 'address', children: initialOptions }])
        const model = ref<CascaderValue[][]>([])
        mounted = mount(createFixture(options, model))
        const trigger = page.getByRole('combobox')
        await trigger.click()
        await userEvent.click(findRow('地址').querySelector('svg.lucide-chevron-right')!)
        await userEvent.keyboard('{ArrowRight}{ArrowDown}{Enter}')
        expect(model.value).toEqual([['address', 1]])
        await userEvent.click(findRow('A'))
        expect(document.activeElement).toBe(trigger.element())
        await userEvent.keyboard('{ArrowDown}')
        expect(trigger.element().getAttribute('aria-activedescendant')).toBe(findRow('B').id)
        const checkbox = findRow('B').querySelector<HTMLElement>('[role="checkbox"]')!
        await userEvent.click(checkbox)
        expect(document.activeElement).toBe(checkbox)
    })

    it('滚动补发的同坐标指针事件保留浏览状态，移动鼠标后可以重新选值', async () => {
        const options = Array.from({ length: STATION_COUNT }, (_, value) => ({ label: `车站 ${value}`, value }))
        const model = ref<CascaderValue[][]>([])
        mounted = mount(createFixture(ref(options), model))
        const trigger = await openWithKeyboard(options.length)
        await userEvent.keyboard('{ArrowDown}')
        const first = findRow(options[0]!.label)
        const { left, top, width, height } = first.getBoundingClientRect()
        const clientX = left + width / 2
        const move = (row: HTMLElement, x: number) => row.dispatchEvent(new PointerEvent('pointermove', {
            pointerType: 'mouse', bubbles: true, clientX: x, clientY: top + height / 2,
        }))
        move(first, clientX)
        await userEvent.keyboard('{PageDown}')
        const current = document.elementFromPoint(clientX, top + height / 2)!.closest<HTMLElement>('[role="option"]')!
        expect(current).not.toBe(first)
        move(current, clientX)
        await userEvent.keyboard('{Enter}')
        expect(model.value).toEqual([])
        expect(trigger.hasAttribute('aria-activedescendant')).toBe(false)
        move(current, left + width / 4)
        await nextTick()
        expect(trigger.getAttribute('aria-activedescendant')).toBe(current.id)
    })

    it('触摸移动和轻触产生的兼容鼠标事件保持原点击目标', async () => {
        const options = [{ label: '地区', value: 'area', children: [{ label: '站点', value: 'station' }] }]
        mounted = mount(Cascader, { props: { options } })
        await page.getByRole('combobox').click()
        const row = findRow('地区')
        row.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch' }))
        row.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
        await nextTick()
        expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(1)
        row.click()
        await nextTick()
        expect(findRow('站点')).toBeVisible()
    })

    it.each([false, true])('multiple=%s 时完整显示窄列长名称，并使换行后的活动项滚入视口', async multiple => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(320, 640)
        const labels = ['杭州市', '长三角联合创新示范园区', 'Department_2026_Fieldwork', '海南藏族自治州', '四川省成都市温江区']
        const options = labels.map((label, value) => ({ label, value, children: [{ value: 'detail', label: '明细' }] }))
        mounted = mount(Cascader, { props: { options, multiple } })
        const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
        trigger.focus()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(page.getByRole('listbox')).toBeVisible()
        await document.fonts.ready
        for (const label of labels) {
            const row = findRow(label)
            const name = row.querySelector<HTMLElement>('[data-slot="cascader-option-label"]')!
            expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
            expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight)
            expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
            expect(row.scrollHeight).toBeLessThanOrEqual(row.clientHeight)
        }
        await userEvent.keyboard('{ArrowUp}')
        const last = findRow(labels.at(-1)!)
        const column = last.closest<HTMLElement>('[role="listbox"]')!
        expect(trigger.getAttribute('aria-activedescendant')).toBe(last.id)
        await expect.poll(() => last.offsetTop + last.offsetHeight <= column.scrollTop + column.clientHeight).toBe(true)
        expect(column.scrollTop).toBeGreaterThan(0)
    })

    it.each([304, 390])('在 %i 像素宽的窗口中打开已选路径时，末级选项各边都在视口内', async width => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(width, 640)
        const target = 9
        const leaves = Array.from({ length: 12 }, (_, value) => ({ label: `高新产业园区 ${value}`, value }))
        const path = [0, 1, 2]
        const options = path.reduceRight<CascaderOption[]>((children, value) => [
            { label: `分区 ${value}`, value, children },
        ], leaves)
        mounted = mount(Cascader, { props: { options, modelValue: [...path, target] } })
        const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
        trigger.focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('dialog')
        await expect.element(panel).toBeVisible()
        await Promise.all(panel.element().getAnimations().map(animation => animation.finished))
        const row = findRow(`高新产业园区 ${target}`)
        expect(trigger.getAttribute('aria-activedescendant')).toBe(row.id)
        await expect.poll(() => {
            const rail = row.closest('[role="listbox"]')!.parentElement!.getBoundingClientRect()
            const bounds = row.getBoundingClientRect()
            return Math.round(Math.max(rail.top - bounds.top, bounds.bottom - rail.bottom,
                rail.left - bounds.left, bounds.right - rail.right))
        }).toBeLessThanOrEqual(0)
    })

    it('反复调整窗口宽度时，换行的键盘活动项保持可见', async () => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        const wide = 720
        const narrow = 320
        const height = 640
        const target = 8
        const options = Array.from({ length: 10 }, (_, value) => ({
            value, label: `高新产业区 ${value + 1}`, children: [{ value: 'detail', label: '明细' }],
        }))
        await page.viewport(wide, height)
        mounted = mount(Cascader, { props: { options, multiple: true } })
        const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
        trigger.focus()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(page.getByRole('listbox')).toBeVisible()
        const panel = page.getByRole('dialog').element()
        await Promise.all(panel.getAnimations().map(animation => animation.finished))
        await userEvent.keyboard('{ArrowDown}'.repeat(target))
        const row = findRow(`高新产业区 ${target}`)
        const column = row.closest<HTMLElement>('[role="listbox"]')!
        const resizeErrors = recordResizeObserverErrors()
        const initialHeight = row.offsetHeight
        await page.viewport(narrow, height)
        await expect.poll(() => row.offsetHeight).toBeGreaterThan(initialHeight)
        const isVisible = () => row.offsetTop >= column.scrollTop
            && row.offsetTop + row.offsetHeight <= column.scrollTop + column.clientHeight
        await expect.poll(isVisible).toBe(true)
        await page.viewport(wide, height)
        await expect.poll(() => row.offsetHeight).toBe(initialHeight)
        await expect.poll(isVisible).toBe(true)
        expect(trigger.getAttribute('aria-activedescendant')).toBe(row.id)
        expect(resizeErrors).toEqual([])
    })

    it('面板关闭时将水平按键留给外层，展开后可用空格勾选并按 Escape 返回', async () => {
        const selected = ref<CascaderValue[][]>([])
        mounted = mount(createFixture(ref(initialOptions), selected))
        const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
        for (const key of ['ArrowLeft', 'ArrowRight']) {
            const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            trigger.dispatchEvent(event)
            expect(event.defaultPrevented).toBe(false)
        }
        await openWithKeyboard()
        await userEvent.keyboard('{ArrowDown} ')
        expect(selected.value).toEqual([['1']])
        expect(findRow('A').querySelector('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('true')
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(trigger)
    })

    it('悬停部分露出的选项时保持列滚动位置和同坐标点击目标', async () => {
        const storeCount = 30
        const clippedIndex = 12
        const options = Array.from({ length: storeCount }, (_, index): CascaderOption => ({
            value: index, label: `门店 ${index}`,
        }))
        const picked = ref<CascaderValue[]>([])
        mounted = mount(defineComponent({
            setup: () => () => h(Cascader, {
                options,
                'onUpdate:modelValue': value => { picked.value = value as CascaderValue[] },
            }),
        }))
        const trigger = page.getByRole('combobox').element() as HTMLElement
        trigger.focus()
        await userEvent.keyboard('{Enter}')
        const listbox = page.getByRole('listbox')
        await expect.element(listbox).toBeVisible()
        const column = listbox.element() as HTMLElement
        const dialog = page.getByRole('dialog').element()
        await Promise.all(dialog.getAnimations().map(animation => animation.finished))
        const row = findRow(`门店 ${clippedIndex}`)
        const rowMidpoint = row.offsetTop + row.offsetHeight / 2
        column.scrollTop = rowMidpoint - column.clientHeight
        const initialScroll = column.scrollTop
        const rowBounds = row.getBoundingClientRect()
        const columnBounds = column.getBoundingClientRect()
        const position = {
            x: rowBounds.left - columnBounds.left + rowBounds.width / 2,
            y: (rowBounds.top + columnBounds.bottom) / 2 - columnBounds.top,
        }
        await userEvent.hover(column, { force: true, position })
        await expect.element(trigger).toHaveAttribute('aria-activedescendant', row.id)
        expect(column.scrollTop).toBe(initialScroll)
        await commands.pressPrimaryPointer()
        await commands.releasePrimaryPointer()
        expect(picked.value).toEqual([clippedIndex])
    })

    it.each(['PageDown', 'scroll'])('%s 浏览子列后从可见的可用项接续，回车只勾选当前高亮', async action => {
        const children = Array.from({ length: STATION_COUNT }, (_, index) => ({
            label: `站点 ${index}`,
            value: index,
            disabled: index === 0 || index === STATION_COUNT - 1,
        }))
        const model = ref<CascaderValue[][]>([])
        const options = ref([{ value: 'line', label: '线路', children }])
        mounted = mount(createFixture(options, model))
        const trigger = await openWithKeyboard(1)
        await userEvent.keyboard('{ArrowDown}{ArrowRight}')
        const first = findRow(children[1]!.label)
        const column = first.parentElement!
        const active = () => trigger.getAttribute('aria-activedescendant')
        expect(active()).toBe(first.id)
        if (action === 'scroll') {
            column.scrollTop = column.clientHeight
            await expect.poll(active).toBeNull()
        } else {
            await userEvent.keyboard('{PageDown}')
        }
        await userEvent.keyboard('{Enter}')
        expect(active()).toBeNull()
        expect(model.value).toEqual([])
        expect(column.scrollTop).toBeGreaterThan(0)
        options.value[0]!.children = [...children, { value: children.length, label: '终点', disabled: true }]
        await nextTick()
        await userEvent.keyboard('{Enter}')
        expect(active()).toBeNull()
        expect(model.value).toEqual([])
        const top = column.getBoundingClientRect().top
        const next = Array.from(column.querySelectorAll<HTMLElement>('[role="option"]:not([data-disabled])'))
            .find(row => row.getBoundingClientRect().top >= top)!
        await userEvent.keyboard('{ArrowDown}')
        expect(active()).toBe(next.id)
        await userEvent.keyboard('{Home}')
        expect(active()).toBe(first.id)
        const last = children.at(-2)!
        await userEvent.keyboard('{End}')
        expect(active()).toBe(findRow(last.label).id)
        await userEvent.keyboard('{PageUp}{Enter}')
        expect(active()).toBeNull()
        expect(model.value).toEqual([])
        await userEvent.keyboard('{End}{Enter}')
        expect(model.value).toEqual([['line', last.value]])
        expect(document.activeElement).toBe(trigger)
    })

    it('整列禁用时可以翻页和跳到首尾阅读', async () => {
        const options = Array.from({ length: STATION_COUNT }, (_, value) => ({
            label: `站点 ${value}`, value, disabled: true,
        }))
        const model = ref<CascaderValue[][]>([])
        mounted = mount(createFixture(ref(options), model))
        const trigger = await openWithKeyboard(options.length)
        const column = findRow(options[0]!.label).parentElement!
        await userEvent.keyboard('{PageDown}')
        expect(column.scrollTop).toBeGreaterThan(0)
        await userEvent.keyboard('{Home}')
        expect(column.scrollTop).toBe(0)
        await userEvent.keyboard('{End}{Enter}')
        expect(column.scrollTop + column.clientHeight).toBe(column.scrollHeight)
        expect(trigger.hasAttribute('aria-activedescendant')).toBe(false)
        expect(model.value).toEqual([])
    })

    it('方向键滚动长选项列并通过角色暴露级联选择状态', async () => {
        const storeCount = 30
        const blockedStore = 2
        const visitedStore = 12
        const opts = Array.from({ length: storeCount }, (_, index): CascaderOption => ({
            value: index + 1,
            label: `门店 ${index + 1}`,
            disabled: index + 1 === blockedStore,
        }))
        const selected = ref<CascaderValue[]>([])
        mounted = mount(defineComponent({
            setup: () => () => h(Cascader, {
                options: opts,
                ariaLabel: '选择门店',
                modelValue: selected.value,
                'onUpdate:modelValue': value => { selected.value = value as CascaderValue[] },
            }),
        }))
        const trigger = page.getByRole('combobox', { name: '选择门店' })
        const triggerElement = trigger.element() as HTMLElement
        expect(triggerElement.getAttribute('aria-expanded')).toBe('false')
        triggerElement.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
        const dialog = page.getByRole('dialog')
        const list = dialog.getByRole('listbox', { name: '选择门店' })
        const first = list.getByRole('option', { name: '门店 1', exact: true })
        const blocked = list.getByRole('option', { name: `门店 ${blockedStore}`, exact: true })
        await expect.element(blocked).toHaveAttribute('aria-disabled', 'true')
        expect(trigger.element().getAttribute('aria-controls')).toBe(dialog.element().id)
        expect(first.element().getAttribute('aria-selected')).toBe('false')

        await userEvent.keyboard('{ArrowDown}{ArrowDown}')
        expect(trigger.element().getAttribute('aria-activedescendant'))
            .toBe(list.getByRole('option', { name: '门店 3', exact: true }).element().id)

        const target = list.getByRole('option', { name: `门店 ${visitedStore}`, exact: true })
        const steps = visitedStore - 3
        const visibleInColumn = (item: Element) => {
            const column = list.element()
            const { top, bottom } = item.getBoundingClientRect()
            const viewportTop = column.getBoundingClientRect().top + column.clientTop
            return Math.round(top - viewportTop) >= 0 && Math.round(bottom - viewportTop) <= column.clientHeight
        }
        await userEvent.keyboard('{ArrowDown}'.repeat(steps))
        expect(trigger.element().getAttribute('aria-activedescendant')).toBe(target.element().id)
        await expect.poll(() => visibleInColumn(target.element())).toBe(true)
        expect(list.element().scrollTop).toBeGreaterThan(0)

        await userEvent.keyboard('{ArrowUp}'.repeat(steps + 1))
        expect(trigger.element().getAttribute('aria-activedescendant')).toBe(first.element().id)
        await expect.poll(() => visibleInColumn(first.element())).toBe(true)
        await userEvent.keyboard('{Enter}')
        expect(selected.value).toEqual([1])
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')

        await userEvent.keyboard('{Enter}')
        await expect.element(first).toHaveAttribute('aria-selected', 'true')

        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        selected.value = [visitedStore]
        await userEvent.keyboard('{Enter}')
        await expect.element(target).toHaveAttribute('aria-selected', 'true')
        await expect.poll(() => visibleInColumn(target.element())).toBe(true)
    })

    it('弹层在空状态和列选项间切换时保持触发器引用有效', async () => {
        const options = ref<CascaderOption[]>([])
        mounted = mount(defineComponent({ setup: () => () => h(Cascader, { options: options.value, open: true }) }))
        const trigger = page.getByRole('combobox').element()
        const controlledPopup = () => document.getElementById(trigger.getAttribute('aria-controls')!)

        await expect.element(page.getByText('暂无数据。')).toBeVisible()
        const popup = controlledPopup()
        expect(popup?.getAttribute('role')).toBe('dialog')
        options.value = initialOptions
        await expect.element(page.getByRole('option', { name: 'A' })).toBeVisible()
        expect(controlledPopup()).toBe(popup)
        options.value = []
        await expect.element(page.getByText('暂无数据。')).toBeVisible()
        expect(controlledPopup()).toBe(popup)
    })

    it('用选项文字命名复选框并在 Tab 导航中跳过禁用项', async () => {
        const options = ref<CascaderOption[]>([
            { value: 'first', label: '可选项甲' },
            { value: 'blocked', label: '禁用项', disabled: true },
            { value: 'last', label: '可选项乙' },
        ])
        const model = ref<CascaderValue[][]>([])
        mounted = mount(createFixture(options, model))
        await openWithKeyboard(options.value.length)

        const firstRow = findRow('可选项甲')
        const first = await focusCheckboxWithKeyboard(firstRow)
        const disabled = findRow('禁用项').querySelector<HTMLButtonElement>('[role="checkbox"]')!
        const last = findRow('可选项乙').querySelector<HTMLButtonElement>('[role="checkbox"]')!
        expect(computeAccessibleName(first)).toBe('可选项甲')
        expect(computeAccessibleName(disabled)).toBe('禁用项')
        expect(computeAccessibleName(last)).toBe('可选项乙')
        expect(disabled.disabled).toBe(true)

        await userEvent.tab()
        expect(document.activeElement).toBe(last)
        disabled.focus()
        expect(document.activeElement).toBe(last)
        disabled.click()
        expect(model.value).toEqual([])
        expect(disabled.getAttribute('aria-checked')).toBe('false')

        await userEvent.keyboard(' ')
        expect(model.value).toEqual([['last']])
        expect(last.getAttribute('aria-checked')).toBe('true')
    })

    it('选项重排后仍将可见焦点显示在实际键盘聚焦的多选项上', async () => {
        const options = ref<CascaderOption[]>([...initialOptions])
        mounted = mount(createFixture(options))

        await openWithKeyboard()
        const checkboxA = await focusCheckboxWithKeyboard(findRow('A'))

        options.value = [options.value[1]!, options.value[0]!]
        await nextTick()

        expect(document.activeElement).toBe(checkboxA)
        expect(findRow('A').hasAttribute('data-focus-visible')).toBe(true)
        expect(findRow('B').hasAttribute('data-focus-visible')).toBe(false)

        checkboxA.blur()
        await nextTick()
        expect(document.querySelectorAll('[data-focus-visible]')).toHaveLength(0)
    })

    it('移除聚焦选项并重新打开后不会保留已失效的可见焦点', async () => {
        const options = ref<CascaderOption[]>([...initialOptions])
        mounted = mount(createFixture(options))

        const trigger = await openWithKeyboard()
        await focusCheckboxWithKeyboard(findRow('A'))

        options.value = [options.value[1]!]
        await nextTick()
        expect(document.querySelectorAll('[data-focus-visible]')).toHaveLength(0)

        await userEvent.click(trigger)
        await nextTick()
        await userEvent.click(trigger)
        await expect.poll(() => document.querySelectorAll('[role="option"]')).toHaveLength(1)
        expect(document.querySelector('[role="option"]')?.hasAttribute('data-focus-visible')).toBe(false)
    })

    it('相同值出现在不同列时只标记完整路径对应的行', async () => {
        const options = ref<CascaderOption[]>([
            { value: 'same', label: 'Parent', children: [{ value: 'same', label: 'Child' }] },
            { value: 1, label: 'Other' },
        ])
        const model = ref<CascaderValue[][]>([])
        mounted = mount(createFixture(options, model))

        await openWithKeyboard()
        await userEvent.hover(findRow('Parent'))
        const parentCheckbox = await focusCheckboxWithKeyboard(findRow('Parent'))
        await userEvent.tab()
        const otherCheckbox = findRow('Other').querySelector<HTMLElement>('[role="checkbox"]')!
        await expect.poll(() => document.activeElement).toBe(otherCheckbox)
        await userEvent.tab()

        const childCheckbox = findRow('Child').querySelector<HTMLButtonElement>('[role="checkbox"]')!
        await expect.poll(() => document.activeElement).toBe(childCheckbox)
        expect(computeAccessibleName(parentCheckbox)).toBe('Parent')
        expect(computeAccessibleName(childCheckbox)).toBe('Child')
        expect(childCheckbox.matches(':focus-visible')).toBe(true)
        expect(findRow('Parent').hasAttribute('data-focus-visible')).toBe(false)
        expect(findRow('Child').hasAttribute('data-focus-visible')).toBe(true)

        options.value[0]!.disabled = true
        await nextTick()
        expect(childCheckbox.disabled).toBe(false)
        expect(document.activeElement).toBe(childCheckbox)
        await userEvent.keyboard(' ')
        expect(model.value).toEqual([['same', 'same']])
    })

    it.each([
        { dir: 'ltr', enter: 'ArrowRight', back: 'ArrowLeft', multiple: false },
        { dir: 'rtl', enter: 'ArrowLeft', back: 'ArrowRight', multiple: false },
        { dir: 'ltr', enter: 'ArrowRight', back: 'ArrowLeft', multiple: true },
        { dir: 'rtl', enter: 'ArrowLeft', back: 'ArrowRight', multiple: true },
    ])('$dir 布局和 multiple=$multiple 时，窄视口按列移动并保持活动项可见', async ({ dir, enter, back, multiple }) => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(320, 850)
        const options: CascaderOption[] = [{
            value: 'country', label: '中国', children: [{
                value: 'province', label: '浙江省', children: [{
                    value: 'city', label: '杭州市', children: [{ value: 'district', label: '西湖区' }],
                }],
            }],
        }]
        mounted = mount(defineComponent({ setup: () => () => h('section', { dir }, [
            h(Cascader, { options, multiple, ariaLabel: '收货地区' }),
        ]) }))

        const trigger = document.querySelector<HTMLElement>('[role="combobox"]')!
        trigger.focus()
        expect(document.activeElement).toBe(trigger)
        await userEvent.keyboard('{ArrowDown}')
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
        await expect.element(page.getByRole('listbox', { name: '收货地区' })).toBeVisible()
        expect(document.activeElement).toBe(trigger)
        const arrow = findRow('中国').querySelector('svg.lucide-chevron-right')!
        await expect.poll(() => getComputedStyle(arrow).rotate).toBe(dir === 'rtl' ? '180deg' : 'none')
        await userEvent.keyboard('{ArrowDown}')
        await userEvent.hover(findRow('中国'))
        for (const label of ['浙江省', '杭州市', '西湖区']) {
            await userEvent.keyboard(`{${enter}}`)
            await expect.poll(() => findRow(label).id === trigger.getAttribute('aria-activedescendant')).toBe(true)
        }
        const labels = ['收货地区', '第 2 级：中国的子选项', '第 3 级：浙江省的子选项', '第 4 级：杭州市的子选项']
        for (const name of labels) {
            await expect.element(page.getByRole('listbox', { name })).toBeVisible()
        }

        const measureActiveRow = (label: string) => {
            const row = findRow(label)
            const rail = row.closest('[role="listbox"]')!.parentElement!.getBoundingClientRect()
            const bounds = row.getBoundingClientRect()
            return {
                active: row.id === trigger.getAttribute('aria-activedescendant'),
                clippedPixels: Math.max(0, Math.round(rail.left - bounds.left), Math.round(bounds.right - Math.min(rail.right, window.innerWidth))),
            }
        }

        await expect.poll(() => measureActiveRow('西湖区')).toEqual({ active: true, clippedPixels: 0 })
        await expect.poll(() => getComputedStyle(arrow).rotate).toBe('90deg')
        mounted.element.setAttribute('dir', dir === 'rtl' ? 'ltr' : 'rtl')
        await expect.poll(() => getComputedStyle(arrow).direction).not.toBe(dir)
        await expect.poll(() => measureActiveRow('西湖区')).toEqual({ active: true, clippedPixels: 0 })
        for (const label of ['杭州市', '浙江省', '中国']) {
            await userEvent.keyboard(`{${enter}}`)
            await expect.poll(() => findRow(label).id === trigger.getAttribute('aria-activedescendant')).toBe(true)
        }
        await expect.poll(() => measureActiveRow('中国')).toEqual({ active: true, clippedPixels: 0 })
        await userEvent.keyboard(`{${back}}`)
        await expect.poll(() => measureActiveRow('浙江省')).toEqual({ active: true, clippedPixels: 0 })
        expect(document.activeElement).toBe(trigger)
    })
})
