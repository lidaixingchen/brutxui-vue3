import { expect, it, onTestFinished, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Countdown from './Countdown.vue'
import { MILLISECONDS_PER_SECOND } from './countdown-format'
import '../../../dist/styles.css'

const compactWidth = '9rem'
const regularWidth = '18rem'
const deadline = Date.UTC(2030, 0, 1)
const hour = 60 * 60 * MILLISECONDS_PER_SECOND
const duration = 25 * hour + 789

it('窄卡中毫秒紧随整秒，放宽后完整时钟单独排在天数之后', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(deadline - duration)
    const width = ref(compactWidth)
    const view = mount({
        render: () => h('div', { style: { width: width.value } }, [
            h(Countdown, { value: deadline, format: 'DD [d] HH:mm:ss.SSS', size: 'lg', variant: 'card' }),
        ]),
    })
    onTestFinished(() => {
        view.unmount()
        now.mockRestore()
    })
    await nextTick()
    const timer = view.element.querySelector('[role="timer"]')!
    expect(timer.textContent).toBe('01 d 01:00:00.789')
    const clock = timer.querySelector('.metric-reading > span:last-child')!
    const range = document.createRange()
    range.selectNodeContents(clock)
    const rows = () => new Set([...range.getClientRects()].filter(r => r.width > 0).map(r => Math.round(r.top))).size
    await expect.poll(rows).toBe(2)
    const seconds = [...clock.childNodes].find(node => node.textContent === '00.789')!
    const fraction = document.createRange()
    fraction.selectNodeContents(seconds)
    expect(fraction.getClientRects()).toHaveLength(1)
    expect(view.element.scrollWidth).toBe(view.element.clientWidth)
    width.value = regularWidth
    await nextTick()
    await expect.poll(rows).toBe(1)
    expect(view.element.scrollWidth).toBe(view.element.clientWidth)
})
