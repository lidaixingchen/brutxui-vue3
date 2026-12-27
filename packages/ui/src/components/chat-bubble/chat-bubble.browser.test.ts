import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@/test/browser-mount'
import ChatBubble from './ChatBubble.vue'
import ChatContainer from './ChatContainer.vue'
import type { ChatMessage } from './types'
import '../../../dist/styles.css'

const NARROW_WIDTH = '10rem'
const WIDE_WIDTH = '32rem'
const PIXEL_TOLERANCE = 1
let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

function mountMessage(dir: 'ltr' | 'rtl', width: string, message: ChatMessage) {
    mounted = mount({
        setup: () => () => h('div', { dir, style: { width } }, [
            h(ChatBubble, { message, size: 'lg' }, () => h('span', { 'data-body': '' }, message.content)),
        ]),
    })
    const body = mounted.element.querySelector<HTMLElement>('[data-body]')!
    const bubble = body.parentElement!
    const column = bubble.parentElement!
    return { body, bubble, column, row: column.parentElement! }
}

describe.each(['ltr', 'rtl'] as const)('聊天气泡布局（%s）', dir => {
    it('自定义日期分组标题在消息栏内完整换行', () => {
        const label = 'Saturday_October_13_2018_15:30:00_GMT+08:00'
        mounted = mount({
            setup: () => () => h('div', { dir, style: { width: NARROW_WIDTH } }, [
                h(ChatContainer, {
                    groupByTime: true,
                    dateFormat: () => label,
                    messages: [{ id: 'dated', content: '你好', timestamp: new Date('2018-10-13T15:30:00Z') }],
                }),
            ]),
        })
        const log = mounted.element.querySelector<HTMLElement>('[role="log"]')!
        expect(log.firstElementChild!.textContent).toContain(label)
        expect(log.scrollWidth).toBeLessThanOrEqual(log.clientWidth + PIXEL_TOLERANCE)
    })

    it('系统消息的时间与换行正文居中对齐', () => {
        const { body, column, bubble } = mountMessage(dir, WIDE_WIDTH, {
            id: 'system', content: '版次一\n版次二', variant: 'system', timestamp: '14:00',
        })
        const range = document.createRange()
        range.selectNodeContents(body)
        const lineHeight = Number.parseFloat(getComputedStyle(body).lineHeight)
        expect(range.getBoundingClientRect().height).toBeGreaterThan(lineHeight)
        const time = column.lastElementChild!.getBoundingClientRect()
        const message = bubble.getBoundingClientRect()
        expect(Math.abs((time.left + time.right - message.left - message.right) / 2)).toBeLessThanOrEqual(PIXEL_TOLERANCE)
    })

    it('小头像在加宽字距后保持双字姓名和表情在边框内', () => {
        const names = ['张伟', 'WW', '👩🏽‍💻🚀', '🇨🇳🇯🇵']
        mounted = mount({
            setup: () => () => h('div', { dir, style: { width: NARROW_WIDTH } }, names.map(name =>
                h(ChatBubble, { message: { id: name, content: '你好', name }, size: 'sm' }))),
        })
        const avatars = mounted.element.querySelectorAll<HTMLElement>('[title]')
        expect(avatars).toHaveLength(names.length)
        for (const avatar of avatars) {
            const label = avatar.querySelector('span')!
            label.style.letterSpacing = '0.12em'
            label.style.lineHeight = '1.5'
            const range = document.createRange()
            range.selectNodeContents(label)
            const text = range.getBoundingClientRect()
            const frame = avatar.getBoundingClientRect()
            const left = frame.left + avatar.clientLeft
            const top = frame.top + avatar.clientTop
            expect(text.width).toBeGreaterThan(0)
            expect(text.left).toBeGreaterThanOrEqual(left - PIXEL_TOLERANCE)
            expect(text.right).toBeLessThanOrEqual(left + avatar.clientWidth + PIXEL_TOLERANCE)
            expect(text.top).toBeGreaterThanOrEqual(top - PIXEL_TOLERANCE)
            expect(text.bottom).toBeLessThanOrEqual(top + avatar.clientHeight + PIXEL_TOLERANCE)
        }
    })

    it('双向对话中的句末标点跟随消息正文', () => {
        const content = dir === 'rtl' ? '已送达。' : 'مرحبا!'
        const { body } = mountMessage(dir, WIDE_WIDTH, { id: 'mixed', variant: 'sent', content })
        const text = body.firstChild!
        const charLeft = (index: number) => {
            const range = document.createRange()
            range.setStart(text, index)
            range.setEnd(text, index + 1)
            return range.getBoundingClientRect().left
        }
        const punctuation = charLeft(content.length - 1)
        expect(punctuation > charLeft(0)).toBe(dir === 'rtl')
    })

    it.each(['sent', 'received', 'system'] as const)('短消息按可用空间排版（%s）', variant => {
        const { body, bubble, column } = mountMessage(dir, WIDE_WIDTH, { id: 'short', variant, content: '你好' })
        const range = document.createRange()
        range.selectNodeContents(body)
        expect(range.getClientRects()).toHaveLength(1)
        const rect = bubble.getBoundingClientRect()
        const bounds = column.getBoundingClientRect()
        const end = (variant === 'sent') !== (dir === 'rtl')
        const offset = variant === 'system'
            ? (rect.left + rect.right - bounds.left - bounds.right) / 2
            : end ? rect.right - bounds.right : rect.left - bounds.left
        expect(Math.abs(offset)).toBeLessThanOrEqual(PIXEL_TOLERANCE)
    })

    it.each(['sent', 'received'] as const)('窄栏内头像与姓名并排，正文使用整行宽度（%s）', variant => {
        const { bubble, column, row } = mountMessage(dir, NARROW_WIDTH, {
            id: 'proof', variant, name: 'Lin', content: 'https://example.com/poster/proof/second', timestamp: '14:02',
        })
        const avatar = row.querySelector('[title]')!.getBoundingClientRect()
        const name = column.firstElementChild!.getBoundingClientRect()
        const message = bubble.getBoundingClientRect()
        const time = column.lastElementChild!.getBoundingClientRect()
        const onRight = (variant === 'sent') !== (dir === 'rtl')
        expect(onRight ? avatar.left - name.right : name.left - avatar.right).toBeGreaterThan(0)
        expect(Math.abs((avatar.top + avatar.bottom - name.top - name.bottom) / 2)).toBeLessThanOrEqual(PIXEL_TOLERANCE)
        expect(message.top).toBeGreaterThan(avatar.bottom)
        expect(message.width).toBeGreaterThanOrEqual(row.clientWidth - PIXEL_TOLERANCE)
        const offset = onRight ? time.right - message.right : time.left - message.left
        expect(Math.abs(offset)).toBeLessThanOrEqual(PIXEL_TOLERANCE)
    })

    it.each(['sent', 'received'] as const)('姓名、长链接和时间戳在窄栏内换行（%s）', variant => {
        const { bubble, column, row } = mountMessage(dir, NARROW_WIDTH, {
            id: 'long',
            variant,
            name: 'BrutxStudioCommunitySupport',
            content: 'https://example.com/design_components_release_notes',
            timestamp: '2026-12-26T18:25:43+08:00',
            status: 'delivered',
        })
        for (const element of [row, column, bubble, ...column.children]) {
            expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + PIXEL_TOLERANCE)
        }
    })
})
