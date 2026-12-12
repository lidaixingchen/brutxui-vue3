import { expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, ref, TransitionGroup } from 'vue'
import { mount } from '@/test/browser-mount'
import Badge from './Badge.vue'
import Button from '../button/Button.vue'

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
