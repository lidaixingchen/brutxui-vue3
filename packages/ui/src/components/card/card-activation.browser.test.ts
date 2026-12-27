import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref, type VNode } from 'vue'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import Input from '../input/Input.vue'
import Card3D from '../card-3d/Card3D.vue'
import Card from './Card.vue'
import '../../../dist/styles.css'

const TITLE = '计划概览'
const LONG_FILENAME = 'QuarterlyProductReportInternationalization.csv'
const CARD_WIDTH = 220

describe.each(['Card', 'Card3D'])('%s 的主操作与内容控件', (name) => {
    function setup(children = true) {
        const extra = ref(children)
        const disabled = ref(false)
        const title = ref(TITLE)
        const inputValue = ref('')
        const main = vi.fn()
        const save = vi.fn()
        function content() {
            const nodes: VNode[] = [h('h3', title.value), h('p', LONG_FILENAME)]
            if (extra.value) {
                nodes.push(h(Button, { type: 'button', onClick: save }, () => '保存'))
                nodes.push(h('label', { for: 'card-note' }, '备注'))
                nodes.push(h(Input, {
                    id: 'card-note',
                    modelValue: inputValue.value,
                    'onUpdate:modelValue': value => { inputValue.value = String(value) },
                }))
                nodes.push(h('details', [h('summary', '更多'), '说明']))
            }
            return nodes
        }

        const fixture = mount(defineComponent({
            setup: () => () => h('section', { tabindex: -1, style: { width: `${CARD_WIDTH}px` } }, [
                name === 'Card'
                    ? h(Card, { interactive: true, disabled: disabled.value, onActivate: main }, content)
                    : h(Card3D, { clickable: true, disabled: disabled.value, onClick: main }, content),
            ]),
        }))
        onTestFinished(fixture.unmount)
        const get = <T extends HTMLElement = HTMLElement>(selector: string) => fixture.element.querySelector<T>(selector)!
        const action = () => get('[role="button"]')
        const child = () => get('button:not([data-slot="card-primary-action"])')
        return { action, child, get, main, save, disabled, title, extra, inputValue, start: fixture.element as HTMLElement }
    }

    it('区分主次操作并保留正文、标签、摘要及输入框的默认行为', async () => {
        const card = setup()
        await expect.poll(() => card.action()?.dataset.slot).toBe('card-primary-action')
        expect(card.action()).toHaveAccessibleName(TITLE)
        expect(card.action().contains(card.child())).toBe(false)
        expect(card.get('p').scrollWidth).toBeLessThanOrEqual(card.get('p').clientWidth)
        card.start.focus()
        await userEvent.tab()
        expect(card.action()).toHaveFocus()
        await userEvent.keyboard('{Enter}[Space]')
        expect(card.main).toHaveBeenCalledTimes(2)
        await userEvent.tab()
        expect(card.child()).toHaveFocus()
        await userEvent.keyboard('{Enter}[Space]')
        expect(card.save).toHaveBeenCalledTimes(2)
        await userEvent.tab({ shift: true })
        expect(card.action()).toHaveFocus()
        await userEvent.click(card.get('summary'))
        expect(card.get<HTMLDetailsElement>('details').open).toBe(true)
        await userEvent.click(card.get('label'))
        expect(card.get('input')).toHaveFocus()
        await userEvent.keyboard('one two{Enter}')
        expect(card.inputValue.value).toBe('one two')
        expect(card.main).toHaveBeenCalledTimes(2)
        await userEvent.click(card.get('h3'))
        expect(card.main).toHaveBeenCalledTimes(3)
        card.title.value = '任务分配'
        await expect.poll(() => card.action().getAttribute('aria-label')).toBe('任务分配')
    })

    it('切换内部控件时保持焦点，禁用只作用于卡片主操作', async () => {
        const card = setup(false)
        card.action().focus()
        card.extra.value = true
        await expect.poll(() => card.action()?.dataset.slot).toBe('card-primary-action')
        await expect.poll(() => document.activeElement).toBe(card.action())
        card.extra.value = false
        await expect.poll(() => card.action()?.dataset.slot).toBeUndefined()
        await expect.poll(() => document.activeElement).toBe(card.action())
        card.extra.value = true
        card.disabled.value = true
        await expect.poll(() => card.action()?.dataset.slot).toBe('card-primary-action')
        expect(card.action().tabIndex).toBe(-1)
        expect(card.action()).toHaveAttribute('aria-disabled', 'true')
        expect(card.child().closest('[aria-disabled="true"]')).toBeNull()
        await userEvent.click(card.child())
        expect(card.save).toHaveBeenCalledOnce()
        expect(card.main).not.toHaveBeenCalled()
    })

    it('空格配对并在失焦时取消，输入法组合键保留默认行为', async () => {
        const card = setup(false)
        const target = card.action()
        const dispatch = (type: 'keydown' | 'keyup', key: string, options?: KeyboardEventInit) =>
            target.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...options }))
        target.focus()
        expect(dispatch('keydown', 'Enter', { isComposing: true })).toBe(true)
        expect(dispatch('keydown', ' ', { repeat: true })).toBe(false)
        dispatch('keyup', ' ')
        dispatch('keydown', ' ')
        target.blur()
        target.focus()
        dispatch('keyup', ' ')
        expect(card.main).not.toHaveBeenCalled()
        dispatch('keydown', 'Enter')
        target.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
        expect(card.main).toHaveBeenCalledTimes(2)
        await userEvent.keyboard('{Enter}')
        await new Promise(requestAnimationFrame)
        target.click()
        expect(card.main).toHaveBeenCalledTimes(4)
    })
})
