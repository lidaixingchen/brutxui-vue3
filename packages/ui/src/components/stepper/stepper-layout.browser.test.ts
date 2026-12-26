import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Stepper from './Stepper.vue'

const VIEWPORT_WIDTH = 390
const VIEWPORT_HEIGHT = 844
const STEPPER_CONTENT_WIDTH = 258
const steps = [
    { id: 1, title: '账户信息', description: '填写基本资料' },
    { id: 2, title: '安全设置', description: '设置密码与验证' },
    { id: 3, title: '偏好配置', description: '个性化设置' },
    { id: 4, title: '完成', description: '注册成功' },
]

let host: HTMLDivElement | null = null
let wrapper: ReturnType<typeof mount> | null = null
let originalViewport: { width: number; height: number } | null = null

afterEach(async () => {
    wrapper?.unmount()
    wrapper = null
    host?.remove()
    host = null
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = null
    }
})

describe('Stepper horizontal label geometry', () => {
    it('长描述随容器伸缩时稳定分列，并保留当前步骤', async () => {
        const sequence = [...steps, { id: 5, title: '确认' }].map(step => ({
            ...step, description: '请确认以上资料与账户信息是否准确',
        }))
        const width = ref(STEPPER_CONTENT_WIDTH)
        const errors: string[] = []
        function onError(event: ErrorEvent) {
            if (event.message.includes('ResizeObserver loop')) errors.push(event.message)
        }
        window.addEventListener('error', onError)
        try {
            wrapper = mount({
                render: () => h('section', { style: { width: `${width.value}px` } }, [
                    h(Stepper, { steps: sequence, modelValue: sequence.length - 1, clickable: true, size: 'lg' }),
                ]),
            })
            const list = wrapper.element.querySelector<HTMLElement>('[data-step-track]')!
            const last = list.lastElementChild!
            const visible = () => last.getBoundingClientRect().right <= list.getBoundingClientRect().right + 1
            await expect.poll(() => list.scrollWidth > list.clientWidth && visible()).toBe(true)
            width.value = VIEWPORT_WIDTH
            await expect.poll(() => list.scrollWidth <= list.clientWidth).toBe(true)
            width.value = STEPPER_CONTENT_WIDTH
            await expect.poll(() => list.scrollWidth > list.clientWidth && visible()).toBe(true)
            await new Promise(requestAnimationFrame)
            expect(errors).toEqual([])
        } finally {
            window.removeEventListener('error', onError)
        }
    })

    it.each(['ltr', 'rtl'])('%s 窄栏中步骤保持间距，当前项和聚焦项随容器滚动', async dir => {
        const sequence = [...steps, ...steps].map((step, index) => ({ ...step, id: index }))
        const active = ref(sequence.length - 1)
        const width = ref(STEPPER_CONTENT_WIDTH)
        const interactive = ref(true)
        wrapper = mount({
            render: () => h('section', { dir, style: { width: `${width.value}px` } }, [
                h(Stepper, { steps: sequence, modelValue: active.value, clickable: interactive.value, size: 'lg', class: 'px-4' }),
            ]),
        })
        const list = wrapper.element.querySelector<HTMLElement>('[data-step-track]')!
        const buttons = [...list.querySelectorAll<HTMLButtonElement>('[data-step-button]')]
        const visible = (button: HTMLButtonElement) => {
            const box = button.closest('[role="listitem"]')!.getBoundingClientRect()
            const viewport = list.getBoundingClientRect()
            return box.left >= viewport.left - 1 && box.right <= viewport.right + 1
        }
        const wholeSteps = () => buttons.every(button => {
            const item = button.closest('[role="listitem"]')!.getBoundingClientRect()
            const viewport = list.getBoundingClientRect()
            return visible(button) || item.right <= viewport.left + 1 || item.left >= viewport.right - 1
        })
        const rects = buttons.map(button => button.getBoundingClientRect()).sort((a, b) => a.left - b.left)
        for (const [i, box] of rects.slice(1).entries()) {
            expect(box.left).toBeGreaterThan(rects[i].right)
        }
        expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
        await expect.element(list).toHaveAttribute('tabindex', '-1')
        await expect.poll(() => visible(buttons.at(-1)!)).toBe(true)
        await expect.poll(wholeSteps).toBe(true)
        buttons[0].focus()
        await expect.poll(() => visible(buttons[0])).toBe(true)
        await expect.poll(wholeSteps).toBe(true)
        buttons[Math.floor(buttons.length / 2)].focus()
        await expect.poll(wholeSteps).toBe(true)
        await userEvent.keyboard('{End}')
        await expect.poll(() => visible(buttons.at(-1)!)).toBe(true)
        interactive.value = false
        active.value = 0
        await expect.poll(() => visible(buttons[0])).toBe(true)
        await expect.element(list).toHaveAttribute('tabindex', '0')
        list.focus()
        await userEvent.keyboard(dir === 'ltr' ? '{ArrowRight}' : '{ArrowLeft}')
        await expect.poll(() => Math.abs(list.scrollLeft)).toBeGreaterThan(0)
        await expect.poll(wholeSteps).toBe(true)
        width.value = STEPPER_CONTENT_WIDTH * sequence.length
        await expect.poll(() => list.scrollWidth <= list.clientWidth).toBe(true)
        await expect.element(list).not.toHaveAttribute('tabindex')
    })

    it.each([
        { name: '原始描述', fixtureSteps: steps, expectMultipleLines: false },
        {
            name: '长描述',
            fixtureSteps: steps.map(step => ({
                ...step,
                title: `${step.title} — Account verification`,
                description: `${step.description} — Complete the account information and verification`,
            })),
            expectMultipleLines: true,
        },
    ])('$name stays within each step and keeps its full text visible', async ({ fixtureSteps, expectMultipleLines }) => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(VIEWPORT_WIDTH, VIEWPORT_HEIGHT)
        host = document.createElement('div')
        host.style.width = `${STEPPER_CONTENT_WIDTH}px`
        document.body.appendChild(host)
        wrapper = mount(Stepper, {
            props: { steps: fixtureSteps, modelValue: 0, orientation: 'horizontal' },
            attachTo: host,
        })
        await nextTick()
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

        const stepItems = [...host.querySelectorAll<HTMLElement>('[role="listitem"]')]
        const stepRects = stepItems.map(step => step.getBoundingClientRect())
        const titles = stepItems.map(step => step.querySelector<HTMLElement>('p')!)
        const descriptions = stepItems.map(step => step.querySelectorAll<HTMLElement>('p')[1]!)
        const descriptionRects = descriptions.map(description => description.getBoundingClientRect())
        const dots = stepItems.map(step => step.querySelector('button')!.getBoundingClientRect())
        const centerX = (rect: DOMRect) => rect.left + rect.width / 2

        for (const [index, title] of titles.entries()) {
            expect(centerX(title.getBoundingClientRect())).toBeCloseTo(centerX(dots[index]!), 0)
        }
        const connectors = [...host.querySelectorAll('[data-step-connector]')]
        expect(connectors).toHaveLength(dots.length - 1)
        for (const [index, connector] of connectors.entries()) {
            const line = connector.getBoundingClientRect()
            expect(line.left).toBeCloseTo(centerX(dots[index]!), 0)
            expect(line.right).toBeCloseTo(centerX(dots[index + 1]!), 0)
            expect(line.top + line.height / 2).toBeCloseTo(dots[index]!.top + dots[index]!.height / 2, 0)
        }

        for (const [index, rect] of descriptionRects.entries()) {
            expect(rect.left).toBeGreaterThanOrEqual(stepRects[index].left)
            expect(rect.right).toBeLessThanOrEqual(stepRects[index].right)
        }
        for (let index = 0; index < descriptionRects.length - 1; index++) {
            expect(descriptionRects[index + 1].left).toBeGreaterThanOrEqual(descriptionRects[index].right)
        }

        for (const description of descriptions) {
            expect(description.scrollWidth).toBeLessThanOrEqual(description.clientWidth)
            if (expectMultipleLines) {
                const range = document.createRange()
                range.selectNodeContents(description)
                expect(range.getClientRects().length).toBeGreaterThan(1)
            }
        }
    })
})

describe('步骤节点的指针反馈', () => {
    it.each(['horizontal', 'vertical'] as const)('%s 保持命中位置，各状态贴合当前投影', async (orientation) => {
        host = document.createElement('div')
        host.style.setProperty('--brutal-shadow-offset-x', '8px')
        host.style.setProperty('--brutal-shadow-offset-y', '6px')
        document.body.appendChild(host)
        const update = vi.fn()
        wrapper = mount(Stepper, {
            props: { steps, modelValue: 1, orientation, 'onUpdate:modelValue': update },
            attachTo: host,
        })

        const buttons = [...host.querySelectorAll('button[data-step-button]')].slice(0, 3)
        for (const [index, button] of buttons.entries()) {
            const dot = button.querySelector('[data-step-dot]')!
            const shadow = () => getComputedStyle(dot).boxShadow
            const base = dot.getBoundingClientRect()
            const trigger = button.getBoundingClientRect()
            // 靠近左上角按压，视觉节点移动后该点仍由原按钮接收松开事件。
            await userEvent.hover(button, { position: { x: 1, y: 1 } })
            const restingShadow = shadow()
            const offset = restingShadow.match(/(-?[\d.]+)px (-?[\d.]+)px 0px 0px$/)
            expect(offset).not.toBeNull()
            expect(dot.getBoundingClientRect().left).toBeCloseTo(base.left)
            expect(dot.getBoundingClientRect().top).toBeCloseTo(base.top)
            await commands.pressPrimaryPointer()
            try {
                await expect.poll(shadow).toBe('none')
                const pressed = dot.getBoundingClientRect()
                expect(pressed.left - base.left).toBeCloseTo(Number(offset![1]))
                expect(pressed.top - base.top).toBeCloseTo(Number(offset![2]))
                expect(button.getBoundingClientRect()).toEqual(trigger)
            } finally {
                await commands.releasePrimaryPointer()
            }
            expect(update).toHaveBeenLastCalledWith(index)
            await expect.poll(shadow).toBe(restingShadow)
            expect(dot.getBoundingClientRect().left).toBeCloseTo(base.left)
            expect(dot.getBoundingClientRect().top).toBeCloseTo(base.top)
        }
        expect(host.querySelector('[aria-current="step"] [data-step-button]')).toBe(buttons[1])
    })
})
