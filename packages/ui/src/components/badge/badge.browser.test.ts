import { expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, ref, TransitionGroup } from 'vue'
import { mount } from '@/test/browser-mount'
import Badge from './Badge.vue'
import Button from '../button/Button.vue'
import '../../../dist/styles.css'

const MIN_ACTION_SIZE = 24

it.each(['sm', 'default', 'lg'] as const)('徽标关闭按钮保留完整点击范围和双向间距（%s）', async size => {
    const wrapper = mount({
        setup: () => () => h('div', { class: 'p-8' }, ['ltr', 'rtl'].map(dir =>
            h('div', { dir }, [
                h(Badge, { size, dot: true, closable: true }, () => '待办'),
                h(Badge, { size, dot: true }, () => '待办'),
            ]))),
    })
    try {
        const actions = page.getByRole('button', { name: '关闭 待办' })
        await expect.element(actions.first()).toBeVisible()
        for (const action of actions.elements()) {
            const rect = action.getBoundingClientRect()
            const label = action.previousElementSibling!.getBoundingClientRect()
            const badge = action.parentElement!
            const dot = badge.firstElementChild!.getBoundingClientRect()
            expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(MIN_ACTION_SIZE)
            expect(badge.clientHeight).toBe(badge.nextElementSibling!.clientHeight)
            const rtl = getComputedStyle(badge).direction === 'rtl'
            expect(rtl ? dot.left - label.right : label.left - dot.right).toBeGreaterThan(0)
            expect(rtl ? label.left - rect.right : rect.left - label.right).toBeGreaterThanOrEqual(0)
        }
    } finally {
        wrapper.unmount()
    }
})

it.each([false, true])('names each action and moves focus after consecutive deletions (transition: %s)', async (animated) => {
    const labels = ref(['待办', '处理中', '已完成'])
    const leaving: (() => void)[] = []
    const wrapper = mount({
        setup: () => () => h('div', [
            h(TransitionGroup, {
                tag: 'div',
                css: false,
                onLeave: (_element: Element, done: () => void) => {
                    if (animated) leaving.push(done)
                    else done()
                },
            }, () => [
                ...labels.value.map(label => h(Badge, {
                    key: label,
                    closable: true,
                    onClose: () => { labels.value = labels.value.filter(item => item !== label) },
                }, () => h('strong', label))),
                h(Button, { key: 'add' }, () => '添加徽标'),
            ]),
        ]),
    })
    try {
        const first = page.getByRole('button', { name: '关闭 待办' })
        const second = page.getByRole('button', { name: '关闭 处理中' })
        const third = page.getByRole('button', { name: '关闭 已完成' })
        const add = page.getByRole('button', { name: '添加徽标' })
        second.element().focus()
        await userEvent.keyboard('[Enter]')
        await expect.element(third).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        await expect.element(first).toHaveFocus()
        await userEvent.keyboard('[Space]')
        await expect.element(add).toHaveFocus()
        expect(leaving).toHaveLength(animated ? 3 : 0)
    } finally {
        for (const done of leaving) done()
        wrapper.unmount()
    }
})
