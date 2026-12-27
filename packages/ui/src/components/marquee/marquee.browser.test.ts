import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Marquee from './Marquee.vue'
import '../../../dist/styles.css'

const narrowWidth = '12rem'
const items = ['WEST COAST', 'PRINT FAIR', 'NIGHT MARKET']
const labels = () => items.map(item => h('span', item))

it.each(['ltr', 'rtl'])('%s 下双向轨道首尾保持和条目间一致的间距', dir => {
    const wrapper = mount({
        render: () => h('div', { dir, style: { width: narrowWidth } }, [
            h(Marquee, { direction: 'left' }, labels),
            h(Marquee, { direction: 'right' }, labels),
        ]),
    })
    try {
        for (const container of wrapper.element.children) {
            const [source, clone] = Array.from(container.children)
            for (const track of [source, clone]) {
                const animation = track.getAnimations()[0]
                animation.pause()
                animation.currentTime = Number(animation.effect!.getTiming().duration) / 2
            }
            const frame = container.getBoundingClientRect()
            const first = source.getBoundingClientRect()
            const second = clone.getBoundingClientRect()
            expect(first.right).toBeCloseTo(frame.x + first.width / 2, 0)
            expect(first.right).toBeCloseTo(second.left, 0)
            const bounds = [...source.children, ...clone.children].map(node => node.getBoundingClientRect())
                .sort((a, b) => a.left - b.left)
            const gap = Number.parseFloat(getComputedStyle(source).columnGap)
            for (const [index, box] of bounds.slice(1).entries()) {
                expect(box.left - bounds[index].right).toBeCloseTo(gap, 0)
            }
        }
    } finally {
        wrapper.unmount()
    }
})

it('暂停只响应本条横幅的悬停和外部控制', async () => {
    const paused = ref(false)
    const wrapper = mount({
        render: () => h('section', { class: 'group' }, [
            h('p', '其他内容'),
            h(Marquee, { pauseOnHover: true, paused: paused.value }, labels),
        ]),
    })
    try {
        const [adjacent, banner] = Array.from(wrapper.element.children)
        const state = () => Array.from(banner.children, track => getComputedStyle(track).animationPlayState)
        await userEvent.hover(adjacent)
        expect(state()).toEqual(['running', 'running'])
        await userEvent.hover(banner)
        expect(state()).toEqual(['paused', 'paused'])
        paused.value = true
        await nextTick()
        await userEvent.hover(adjacent)
        expect(state()).toEqual(['paused', 'paused'])
        paused.value = false
        await nextTick()
        expect(state()).toEqual(['running', 'running'])
    } finally {
        wrapper.unmount()
    }
})

it('链接和控件使用静态原件，切回展示内容后恢复滚动', async () => {
    const links = ref(false)
    const wrapper = mount({
        render: () => h('div', { style: { width: narrowWidth } }, [
            h(Marquee, { fade: true }, () => [
                ...labels(),
                links.value ? h('a', { href: '#dates', id: 'dates' }, '查看全部日期') : null,
            ]),
        ]),
    })
    try {
        const container = wrapper.element.firstElementChild!
        const [source, duplicate] = Array.from(container.children)
        expect(duplicate.textContent).toBe(source.textContent)
        links.value = true
        await expect.poll(() => getComputedStyle(source).animationName).toBe('none')
        expect(getComputedStyle(container).maskImage).toBe('none')
        expect(duplicate.childElementCount).toBe(0)
        const link = wrapper.element.querySelector('a')!
        link.focus()
        expect(document.activeElement).toBe(link)
        expect(container.scrollWidth).toBe(container.clientWidth)
        expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(container.getBoundingClientRect().right)
        links.value = false
        await expect.poll(() => getComputedStyle(source).animationName).toBe('marquee-left')
        expect(duplicate.textContent).toBe(source.textContent)
        expect(getComputedStyle(container).maskImage).not.toBe('none')
    } finally {
        wrapper.unmount()
    }
})
