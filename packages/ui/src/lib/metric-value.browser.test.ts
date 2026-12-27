import { describe, expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Counter from '@/components/counter/Counter.vue'
import Statistic from '@/components/statistic/Statistic.vue'
import '../../dist/styles.css'

const narrow = '9rem'
const regular = '17rem'
const wide = '48rem'
const tolerance = 1
const amount = -12345678901234.5
const reading = '-12,345,678,901,234.50'

function checkReading(host: Element, value: string) {
    const root = host.firstElementChild!
    const frame = root.getBoundingClientRect()
    const readout = root.querySelector('.metric-reading')!
    expect(readout.textContent).toBe(value)
    const range = document.createRange()
    range.selectNodeContents(readout)
    const glyphs = [...range.getClientRects()].filter(rect => rect.width > 0)
    expect(glyphs.length).toBeGreaterThan(0)
    for (const rect of glyphs) {
        expect(rect.left).toBeGreaterThanOrEqual(frame.left - tolerance)
        expect(rect.right).toBeLessThanOrEqual(frame.right + tolerance)
        expect(rect.height).toBeGreaterThanOrEqual(parseFloat(getComputedStyle(document.documentElement).fontSize) - tolerance)
    }
    expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth + tolerance)
}

describe.each(['ltr', 'rtl'] as const)('数值方向 %s', dir => {
    it.each(['counter', 'statistic'])('%s 保持数值可读并随栏宽往返排列', async kind => {
        const width = ref(regular)
        const view = mount({
            render: () => h('section', { dir, style: { width: width.value } }, [
                kind === 'counter'
                    ? h(Counter, { from: amount, to: amount, autoStart: false, decimals: 2, prefix: '¥', suffix: '元', card: true, size: 'lg' })
                    : h(Statistic, { value: amount, precision: 2, prefix: '¥', suffix: '元', variant: 'card', size: 'lg' }),
            ]),
        })
        onTestFinished(view.unmount)
        for (const next of [regular, narrow, wide, narrow]) {
            width.value = next
            await nextTick()
            await expect.poll(() => {
                checkReading(view.element, kind === 'counter' ? `¥${reading}元` : reading)
                return true
            }).toBe(true)
        }
    })
})

it('切换标题与卡片时，计数器为前缀和后缀各保留一个实时实例', async () => {
    let count = 0
    const title = ref(false)
    const card = ref(false)
    const unit = defineComponent({
        setup() {
            onMounted(() => { count++ })
            return () => h('span', { class: 'unit' }, '¥')
        },
    })
    const view = mount({ render: () => h('div', [h(Counter, {
        to: 100, from: 12, autoStart: false, prefixComponent: unit, suffixComponent: unit, card: card.value,
    }, title.value ? { title: () => h('span', { class: 'test-title' }, '总计') } : {})]) })
    onTestFinished(view.unmount)
    const reading = view.element.querySelector('.metric-reading')!
    for (const [hasTitle, hasCard] of [[true, false], [true, true], [false, true], [false, false]]) {
        title.value = hasTitle
        card.value = hasCard
        await nextTick()
        expect(count).toBe(2)
        expect(view.element.querySelectorAll('.unit')).toHaveLength(2)
        const caption = view.element.querySelector('.test-title')
        expect(!!caption).toBe(hasTitle)
        if (caption) expect(caption.getBoundingClientRect().bottom).toBeLessThanOrEqual(reading.getBoundingClientRect().top)
    }
})

it('计数卡片的长标题在卡片内部换行', () => {
    const title = 'InternationalMembershipTransactions'
    const view = mount({ render: () => h('div', { style: { width: narrow } }, [
        h(Counter, { to: 12, card: true, title }),
    ]) })
    onTestFinished(view.unmount)
    expect(view.element.textContent).toContain(title)
    expect(view.element.scrollWidth).toBe(view.element.clientWidth)
})

it.each(['counter', 'statistic'])('%s 以分组标记可换行位置，常规卡片内的金额保持一行', async kind => {
    const value = 123456789.5
    const view = mount({
        render: () => h('section', { style: { width: regular } }, [
            kind === 'counter'
                ? h(Counter, { from: value, to: value, autoStart: false, prefix: '¥', decimals: 2, suffix: '元', card: true, size: 'lg' })
                : h(Statistic, { value, precision: 2, prefix: '¥', suffix: '元', variant: 'card', size: 'lg' }),
        ]),
    })
    onTestFinished(view.unmount)
    const reading = view.element.querySelector('.metric-reading')!
    expect(reading.querySelectorAll('wbr')).toHaveLength(2)
    expect(view.element.textContent).toBe('¥123,456,789.50元')
    await expect.poll(() => {
        const range = document.createRange()
        range.selectNodeContents(reading)
        const lines = [...range.getClientRects()].filter(rect => rect.width > 0)
        return Math.max(...lines.map(rect => rect.top)) - Math.min(...lines.map(rect => rect.top))
    }).toBeLessThanOrEqual(tolerance)
})
