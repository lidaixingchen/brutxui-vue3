import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { nextTick } from 'vue'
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
