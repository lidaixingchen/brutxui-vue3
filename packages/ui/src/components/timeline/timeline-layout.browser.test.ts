import { expect, it, onTestFinished } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Timeline from './Timeline.vue'
import TimelineConnector from './TimelineConnector.vue'
import TimelineContent from './TimelineContent.vue'
import TimelineDot from './TimelineDot.vue'
import TimelineItem from './TimelineItem.vue'
import TimelineSeparator from './TimelineSeparator.vue'
import '../../../dist/styles.css'

const compactWidth = '16rem'
const wideWidth = '38rem'
const narrowWidth = '10rem'
const longName = 'LITHOGRAPHYPRINTMAKINGANTHOLOGY'

function steps() {
    return ['校版', longName].map((title, index) => h(TimelineItem, { key: title }, () => [
        h(TimelineSeparator, () => [
            h(TimelineDot, { shape: index ? 'square' : 'diamond' }),
            index ? null : h(TimelineConnector),
        ]),
        h(TimelineContent, () => title),
    ]))
}

it.each(['ltr', 'rtl'])('交替时间线根据容器切换到单列并保留 %s 阅读顺序', async dir => {
    const width = ref(compactWidth)
    const view = mount({
        render: () => h('div', { dir, style: { width: width.value } }, [
            h(Timeline, { alternate: true }, steps),
        ]),
    })
    onTestFinished(view.unmount)
    const list = view.element.querySelector<HTMLElement>('[role="list"]')!
    const [first, second] = list.querySelectorAll<HTMLElement>('[data-timeline-content]')
    const bounds = () => [first.getBoundingClientRect(), second.getBoundingClientRect()]
    expect(first.clientWidth).toBeGreaterThan(list.clientWidth / 2)
    expect(bounds()[0].left).toBe(bounds()[1].left)
    expect(list.scrollWidth).toBe(list.clientWidth)
    width.value = wideWidth
    await nextTick()
    const [a, b] = bounds()
    if (dir === 'ltr') expect(a.right).toBeLessThan(b.left)
    else expect(a.left).toBeGreaterThan(b.right)
    const axes = [...list.querySelectorAll('[data-timeline-separator]')].map(n => n.getBoundingClientRect().x)
    expect(axes[0]).toBe(axes[1])
    expect(list.textContent).toBe('校版' + longName)
})

it('水平单节点适应窄栏，菱形上下顶点完整显示', async () => {
    const count = ref(1)
    const view = mount({
        render: () => h('div', { style: { width: narrowWidth } }, [
            h(Timeline, { orientation: 'horizontal' }, () => steps().slice(0, count.value)),
        ]),
    })
    onTestFinished(view.unmount)
    const list = view.element.querySelector<HTMLElement>('[role="list"]')!
    const dot = list.querySelector('[data-timeline-separator] > :first-child')!
    expect(list.scrollWidth).toBe(list.clientWidth)
    expect(list.hasAttribute('tabindex')).toBe(false)
    expect(dot.getBoundingClientRect().top).toBeGreaterThanOrEqual(list.getBoundingClientRect().top)
    count.value++
    await expect.element(list).toHaveAttribute('tabindex', '0')
    expect(list.scrollHeight).toBe(list.clientHeight)
    for (const item of list.children) expect(item.clientWidth).toBeLessThanOrEqual(list.clientWidth)
})

it('外层末项中的内层连接线延伸到下一节点', () => {
    const view = mount({
        render: () => h(Timeline, () => h(TimelineItem, () =>
            h(TimelineContent, () => h(Timeline, { 'aria-label': '印刷流程' }, steps)),
        )),
    })
    onTestFinished(view.unmount)
    const nested = view.element.querySelector('[aria-label="印刷流程"]')!
    const wire = nested.querySelector('[data-timeline-connector]')!.getBoundingClientRect()
    const next = nested.querySelectorAll('[data-timeline-separator]')[1].getBoundingClientRect()
    expect(wire.bottom).toBe(next.top)
})
