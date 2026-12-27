import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import CardWindowHeader from './CardWindowHeader.vue'
import '../../../dist/styles.css'

const COLLAPSE = '收起日志'
const EXPAND = '展开日志'
const SAVE = '保存日志'

function setup() {
    const collapsed = ref(false)
    const custom = ref(false)
    const submit = vi.fn((event: Event) => event.preventDefault())
    const fixture = mount(defineComponent({
        setup: () => () => h('form', { onSubmit: submit }, [
            h(CardWindowHeader, {
                title: '操作日志',
                closable: true,
                interactiveLamps: true,
                minimizable: !collapsed.value,
                maximizable: collapsed.value,
                minimizeAriaLabel: COLLAPSE,
                maximizeAriaLabel: EXPAND,
                onMinimize: () => { collapsed.value = true },
                onMaximize: () => { collapsed.value = false },
                onClose: () => { custom.value = true },
            }, custom.value ? { actions: () => h(Button, { type: 'button' }, () => SAVE) } : {}),
            h(Button, { type: 'button' }, () => '其他操作'),
        ]),
    }))
    onTestFinished(fixture.unmount)
    const buttons = () => Array.from(fixture.element.querySelectorAll('button'))
    const toggles = () => buttons().filter(button => [COLLAPSE, EXPAND].includes(button.getAttribute('aria-label') ?? ''))
    return { collapsed, custom, buttons, toggles, submit }
}

describe('窗口标题栏键盘操作', () => {
    it.each(['指示灯', '右侧操作'])('在%s切换状态后跟随对应操作', async (group) => {
        const header = setup()
        const toggle = () => group === '指示灯' ? header.toggles().at(0)! : header.toggles().at(-1)!
        toggle().focus()
        await userEvent.keyboard('{Enter}')
        expect(toggle()).toHaveAccessibleName(EXPAND)
        expect(toggle()).toHaveFocus()
        await userEvent.keyboard('[Space]')
        expect(toggle()).toHaveAccessibleName(COLLAPSE)
        expect(toggle()).toHaveFocus()
        expect(header.submit).not.toHaveBeenCalled()
    })

    it('插槽按钮被禁用时焦点接续到同组可用操作', async () => {
        const saving = ref(false)
        const fixture = mount(defineComponent({
            setup: () => () => h(CardWindowHeader, { title: '操作日志' }, {
                actions: () => [
                    h(Button, { type: 'button', disabled: saving.value }, () => SAVE),
                    h(Button, { type: 'button' }, () => COLLAPSE),
                ],
            }),
        }))
        onTestFinished(fixture.unmount)
        const [save, collapse] = fixture.element.querySelectorAll('button')
        save!.focus()
        saving.value = true
        await nextTick()
        expect(collapse).toHaveFocus()
    })

    it('用插槽替换操作时保留组内焦点，外部操作保持独立', async () => {
        const { buttons, collapsed, custom, submit } = setup()
        const external = buttons().at(-1)!
        buttons().at(-2)!.focus()
        await userEvent.keyboard('{Enter}')
        expect(document.activeElement).toHaveAccessibleName(SAVE)
        external.focus()
        collapsed.value = true
        custom.value = false
        await nextTick()
        expect(external).toHaveFocus()
        expect(submit).not.toHaveBeenCalled()
    })
})
