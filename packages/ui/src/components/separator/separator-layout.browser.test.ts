import { expect, it, onTestFinished } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Separator from './Separator.vue'
import '../../../dist/styles.css'

const label = '校样'
const shortHeight = '3rem'
const longHeight = '7rem'
const compactWidth = '4rem'

it('文字标签命名语义分隔线并尊重调用方提供的名称', async () => {
    const name = ref<string>()
    const decorative = ref(false)
    const view = mount({
        render: () => h('div', [
            h(Separator, { id: 'section', decorative: decorative.value, 'aria-label': name.value }, () => label),
        ]),
    })
    onTestFinished(view.unmount)
    const line = view.element.querySelector<HTMLElement>('#section')!
    await expect.element(line).toHaveAccessibleName(label)
    name.value = '印刷阶段'
    await expect.element(line).toHaveAccessibleName(name.value)
    name.value = undefined
    decorative.value = true
    await nextTick()
    expect(line.getAttribute('role')).toBe('none')
    expect(line.hasAttribute('aria-labelledby')).toBe(false)
    expect(line.textContent).toBe(label)
})

it.each([shortHeight, longHeight])('在 %s 高的工具栏中为竖向分隔文字留出空间', async height => {
    const view = mount({
        render: () => h('div', { style: { height, display: 'flex', alignItems: 'center' } }, [
            h('span', '单色'),
            h(Separator, { orientation: 'vertical', decorative: false }, () => label),
            h('span', '套色'),
        ]),
    })
    onTestFinished(view.unmount)
    const line = view.element.querySelector<HTMLElement>('[role="separator"]')!
    expect(line.scrollWidth).toBe(line.clientWidth)
    expect(line.scrollHeight).toBe(line.clientHeight)
    const [before, text, after] = [...line.children].map(child => child.getBoundingClientRect())
    expect(before.height).toBeGreaterThan(0)
    expect(before.bottom).toBeLessThanOrEqual(text.top)
    expect(text.bottom).toBeLessThanOrEqual(after.top)
    expect(after.height).toBeGreaterThan(0)
    expect(after.bottom).toBeLessThanOrEqual(view.element.getBoundingClientRect().bottom)
    await expect.element(line).toHaveAccessibleName(label)
    expect(line.getAttribute('aria-orientation')).toBe('vertical')
})

it('窄栏中长文字换行后，两侧线段保持可见', () => {
    const view = mount({
        render: () => h('div', { style: { width: compactWidth } }, [
            h(Separator, () => 'MULTICOLOUR'),
        ]),
    })
    onTestFinished(view.unmount)
    const line = view.element.firstElementChild!
    expect(line.scrollWidth).toBe(line.clientWidth)
    for (const stroke of line.querySelectorAll('[aria-hidden]')) {
        expect(stroke.getBoundingClientRect().width).toBeGreaterThan(0)
    }
})

it('按内容定宽的标记两侧仍有线段', () => {
    const view = mount({
        render: () => h('div', { style: { width: 'fit-content' } }, [
            h(Separator, () => '★'),
        ]),
    })
    onTestFinished(view.unmount)
    const line = view.element.firstElementChild!
    const label = line.querySelector('span')!
    expect(label.clientWidth).toBe(label.scrollWidth)
    expect(line.scrollWidth).toBe(line.clientWidth)
    expect(line.firstElementChild!.getBoundingClientRect().width).toBeGreaterThan(0)
})

it('网格中间的短标签使用自身宽度', () => {
    const view = mount({
        render: () => h('div', { style: { display: 'grid', gridTemplateColumns: '1fr auto 1fr', height: '2rem' } }, [
            h('span', 'In'),
            h(Separator, { orientation: 'vertical' }, () => 'OR'),
            h('span', 'Out'),
        ]),
    })
    onTestFinished(view.unmount)
    const separator = view.element.children[1]
    expect(separator.scrollWidth).toBe(separator.clientWidth)
    expect(separator.scrollHeight).toBe(separator.clientHeight)
    expect(separator.firstElementChild!.getBoundingClientRect().height).toBeGreaterThan(0)
})
