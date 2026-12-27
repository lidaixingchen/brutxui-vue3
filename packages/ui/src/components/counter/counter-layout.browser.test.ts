import { expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Counter from './Counter.vue'
import '../../../dist/styles.css'

const narrowWidth = 176
const wideWidth = 368
const roundingTolerance = 1

function fits(container: Element) {
    const value = container.querySelector('[aria-live]')!
    const box = value.parentElement!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(value)
    const text = range.getBoundingClientRect()
    return text.width > 0 && text.left >= box.left - roundingTolerance && text.right <= box.right + roundingTolerance
}

it('等待播放的短读数保持指定字号', async () => {
    const wrapper = mount({
        render: () => h('section', { style: { width: `${narrowWidth}px` } }, [
            h(Counter, { from: 1, to: 1234567, size: 'lg', autoStart: false }),
        ]),
    })
    try {
        await nextTick()
        const value = wrapper.element.querySelector('[aria-live]')!
        expect(value.textContent?.trim()).toBe('1')
        expect(getComputedStyle(value).transform).toBe('none')
    } finally {
        wrapper.unmount()
    }
})

it.each(['rtl', 'ltr'])('%s 窄栏内的长起始值、货币前缀和数量后缀完整可见', async dir => {
    const width = ref(narrowWidth)
    const card = ref(false)
    const wrapper = mount({
        render: () => h('section', { dir, style: { width: `${width.value}px` } }, [
            h(Counter, { from: -1234567, to: 0, autoStart: false, prefix: '¥', suffix: '元', size: 'lg', card: card.value }),
        ]),
    })
    try {
        for (const size of [narrowWidth, wideWidth, narrowWidth]) {
            width.value = size
            await nextTick()
            await expect.poll(() => fits(wrapper.element)).toBe(true)
            const value = wrapper.element.querySelector('[aria-live]')!
            const prefix = value.querySelector('.metric-reading > span:first-child')!
            const suffix = value.querySelector('.metric-reading > span:last-child')!
            expect(prefix.textContent).toBe('¥')
            expect(suffix.textContent).toBe('元')
            const start = prefix.getBoundingClientRect()
            const end = suffix.getBoundingClientRect()
            expect(start.bottom <= end.top || start.right <= end.left + roundingTolerance).toBe(true)
            expect(value.textContent).toBe('¥-1,234,567元')
            card.value = true
        }
    } finally {
        wrapper.unmount()
    }
})

it('从右向左的卡片按字号和宽度调整数值缩放', async () => {
    const value = 1234567
    const wrapper = mount({
        render: () => h('section', { dir: 'rtl', style: { width: `${wideWidth}px` } }, [
            h(Counter, { from: value, to: value, autoStart: false, size: 'lg', suffix: '+', title: '安装量' }),
        ]),
    })
    try {
        await expect.poll(() => fits(wrapper.element)).toBe(true)
        const section = wrapper.element as HTMLElement
        section.style.width = `${narrowWidth}px`
        await expect.poll(() => fits(section)).toBe(true)
        section.style.setProperty('--text-6xl', '6rem')
        await expect.poll(() => fits(section)).toBe(true)
    } finally {
        wrapper.unmount()
    }
})
