import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { DialogRoot, DialogTrigger } from 'reka-ui'
import { expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import DialogContent from './DialogContent.vue'
import DialogDescription from './DialogDescription.vue'
import DialogEnhanced from './DialogEnhanced.vue'
import DialogTitle from './DialogTitle.vue'
import '../../../dist/styles.css'

const variants = [
    { name: 'DialogContent', Component: DialogContent },
    { name: 'DialogEnhanced', Component: DialogEnhanced },
]

function mountDialog(
    Component: typeof DialogContent | typeof DialogEnhanced,
    { forceMount = true, modal = true, initiallyOpen = false } = {},
) {
    const open = ref(initiallyOpen)
    const preserve = ref(forceMount)
    const onInsideMount = vi.fn()
    const onOutsideClick = vi.fn()
    const InsideInput = defineComponent({
        setup() {
            onMounted(onInsideMount)
            return () => h('input', { id: 'inside', 'aria-label': '对话框输入' })
        },
    })
    const wrapper = mount(defineComponent({
        setup: () => () => h(DialogRoot, {
            modal,
            open: open.value,
            'onUpdate:open': (value: boolean) => { open.value = value },
        }, () => [
            h(DialogTrigger, { id: 'trigger' }, () => '打开对话框'),
            h(Button, { id: 'outside', onClick: onOutsideClick }, () => '外部按钮'),
            h(Component, { forceMount: preserve.value }, () => [
                h(DialogTitle, {}, () => '测试对话框'),
                h(DialogDescription, {}, () => '测试原生输入'),
                h(InsideInput),
            ]),
        ]),
    }))
    onTestFinished(() => wrapper.unmount())
    const outside = wrapper.element.querySelector<HTMLButtonElement>('#outside')!
    const trigger = wrapper.element.querySelector<HTMLButtonElement>('#trigger')!
    const input = () => document.querySelector<HTMLInputElement>('#inside')
    const panel = () => document.querySelector<HTMLElement>('[role="dialog"]:not([hidden], [hidden] *)')
    return { outside, trigger, input, panel, open, preserve, onInsideMount, onOutsideClick }
}

const pointerEvents = () => getComputedStyle(document.body).pointerEvents

it.each(variants)('$name preserves mounted input across modal interactions', async ({ Component }) => {
    const { outside, trigger, input, panel, open, onInsideMount, onOutsideClick } = mountDialog(Component)
    await nextTick()
    expect(pointerEvents()).toBe('auto')
    const originalInput = input()!
    expect(originalInput).toBeInstanceOf(HTMLInputElement)
    expect(originalInput.checkVisibility()).toBe(false)
    expect(onInsideMount).toHaveBeenCalledTimes(1)
    expect(panel()).toBeNull()
    expect(outside.closest('[aria-hidden="true"]')).toBeNull()
    trigger.focus()
    await userEvent.keyboard('[Tab]')
    expect(document.activeElement).toBe(outside)
    await userEvent.click(outside)
    expect(onOutsideClick).toHaveBeenCalledTimes(1)

    const inputValue = '保留输入'
    for (const closingMethod of ['escape', 'controlled']) {
        await userEvent.click(trigger)
        await expect.poll(() => document.activeElement).toBe(originalInput)
        expect(input()).toBe(originalInput)
        expect(pointerEvents()).toBe('none')
        expect(document.getElementById(panel()!.getAttribute('aria-labelledby')!)?.textContent).toBe('测试对话框')
        expect(document.getElementById(panel()!.getAttribute('aria-describedby')!)?.textContent).toBe('测试原生输入')
        if (import.meta.env.MODE !== 'test') {
            expect(outside.closest('[aria-hidden="true"]')).not.toBeNull()
        }
        outside.focus()
        expect(document.activeElement).toBe(originalInput)
        await userEvent.keyboard('[Tab]')
        expect(panel()!.contains(document.activeElement)).toBe(true)
        await userEvent.keyboard('[Tab]')
        expect(document.activeElement).toBe(originalInput)
        await userEvent.fill(originalInput, inputValue)

        if (closingMethod === 'escape') {
            await userEvent.keyboard('[Escape]')
        } else {
            const openPanel = panel()!
            open.value = false
            await nextTick()
            expect(openPanel.dataset.state).toBe('closed')
            expect(openPanel.getAnimations().some(animation => animation.playState === 'running')).toBe(true)
        }
        await expect.poll(pointerEvents).toBe('auto')
        await expect.poll(() => document.activeElement).toBe(trigger)
        expect(outside.closest('[aria-hidden="true"]')).toBeNull()
        expect(input()).toBe(originalInput)
        expect(originalInput.value).toBe(inputValue)
        expect(originalInput.checkVisibility()).toBe(false)
        expect(onInsideMount).toHaveBeenCalledTimes(1)
    }

    await userEvent.keyboard('[Tab]')
    expect(document.activeElement).toBe(outside)
    await userEvent.keyboard('[Enter]')
    await userEvent.click(outside)
    expect(onOutsideClick).toHaveBeenCalledTimes(3)
})

it.each(variants)('$name keeps outside interactions available in non-modal mode', async ({ Component }) => {
    const { outside, trigger, input, open, onOutsideClick } = mountDialog(Component, { modal: false })
    await nextTick()
    const originalInput = input()
    await userEvent.click(trigger)
    await expect.poll(() => document.activeElement).toBe(originalInput)
    expect(outside.closest('[aria-hidden="true"]')).toBeNull()
    expect(pointerEvents()).toBe('auto')
    await userEvent.click(outside)
    expect(onOutsideClick).toHaveBeenCalledTimes(1)
    await expect.poll(() => open.value).toBe(false)
    await expect.poll(() => originalInput?.checkVisibility()).toBe(false)
    expect(input()).toBe(originalInput)
})

it.each(variants)('$name initializes modality and focus when mounted open', async ({ Component }) => {
    const { outside, input, panel, open, onInsideMount } = mountDialog(Component, { initiallyOpen: true })
    await expect.poll(() => panel()?.dataset.state).toBe('open')
    const nativeInput = input()!
    await expect.poll(() => document.activeElement).toBe(nativeInput)
    expect(pointerEvents()).toBe('none')
    expect(nativeInput.checkVisibility()).toBe(true)
    if (import.meta.env.MODE !== 'test') {
        expect(outside.closest('[aria-hidden="true"]')).not.toBeNull()
    }

    open.value = false
    await expect.poll(panel).toBeNull()
    expect(pointerEvents()).toBe('auto')
    expect(outside.closest('[aria-hidden="true"]')).toBeNull()
    expect(input()).toBe(nativeInput)
    expect(onInsideMount).toHaveBeenCalledTimes(1)
})

it.each(variants)('$name unmounts its slot after closing by default', async ({ Component }) => {
    const { trigger, input, onInsideMount } = mountDialog(Component, { forceMount: false })
    expect(input()).toBeNull()
    await userEvent.click(trigger)
    const firstInput = input()
    expect(firstInput).toBeInstanceOf(HTMLInputElement)
    await userEvent.keyboard('[Escape]')
    await expect.poll(input).toBeNull()
    await userEvent.click(trigger)
    expect(input()).not.toBe(firstInput)
    expect(onInsideMount).toHaveBeenCalledTimes(2)
})


it.each(variants)('$name changes the retention policy without remounting open content', async ({ Component }) => {
    const { trigger, input, panel, open, preserve, onInsideMount } = mountDialog(Component, { forceMount: false })
    await userEvent.click(trigger)
    const openedPanel = panel()
    const focusedInput = input()!
    await expect.poll(() => document.activeElement).toBe(focusedInput)
    await userEvent.fill(focusedInput, '动态保留')

    for (const keepMounted of [true, false, true]) {
        preserve.value = keepMounted
        await nextTick()
        expect(panel()).toBe(openedPanel)
        expect(input()).toBe(focusedInput)
        expect(focusedInput.value).toBe('动态保留')
        expect(document.activeElement).toBe(focusedInput)
        expect(onInsideMount).toHaveBeenCalledTimes(1)
    }

    open.value = false
    await expect.poll(panel).toBeNull()
    expect(input()).toBe(focusedInput)
    preserve.value = false
    await expect.poll(input).toBeNull()
})

it('applies DialogContent asChild semantics to the preserved proxy element', async () => {
    const onMount = vi.fn()
    const onClick = vi.fn()
    const onOpenAutoFocus = vi.fn()
    const swap = ref(false)
    const Section = defineComponent({
        setup(_, { slots }) {
            onMounted(onMount)
            return () => h(swap.value ? 'article' : 'section', { 'data-proxy-root': '' }, slots.default?.())
        },
    })
    const wrapper = mount(defineComponent({
        setup: () => () => h(DialogRoot, {}, () => [
            h(DialogTrigger, {}, () => '打开代理对话框'),
            h(DialogContent, {
                asChild: true,
                forceMount: true,
                showCloseButton: false,
                'data-proxy-attribute': swap.value ? 'updated' : 'preserved',
                onOpenAutoFocus,
                onClick,
            }, () => h(Section, {}, () => [
                h(DialogTitle, {}, () => '代理对话框'),
                h(DialogDescription, {}, () => '自定义对话框面板'),
                h('input', { 'aria-label': '代理输入' }),
            ])),
        ]),
    }))
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.querySelector('button')!
    await userEvent.click(trigger)
    const originalPanel = document.querySelector<HTMLElement>('[data-proxy-root]')!
    const originalInput = originalPanel.querySelector('input')!
    expect(originalPanel.matches('section[role="dialog"][data-proxy-attribute="preserved"]')).toBe(true)
    expect(originalPanel.classList.contains('z-dialog')).toBe(true)
    await expect.poll(() => document.activeElement).toBe(originalInput)
    await userEvent.click(originalInput)
    expect(onClick).toHaveBeenCalledTimes(1)
    await userEvent.fill(originalInput, '代理输入保留')

    await userEvent.keyboard('[Escape]')
    await expect.poll(() => originalPanel.checkVisibility()).toBe(false)
    await expect.poll(pointerEvents).toBe('auto')
    await userEvent.click(trigger)
    expect(document.querySelector('[data-proxy-root]')).toBe(originalPanel)
    expect(originalPanel.querySelector('input')).toBe(originalInput)
    expect(originalInput.value).toBe('代理输入保留')
    expect(onMount).toHaveBeenCalledTimes(1)
    await expect.poll(() => document.activeElement).toBe(originalInput)
    const openedCount = onOpenAutoFocus.mock.calls.length

    swap.value = true
    const updatedPanel = () => document.querySelector<HTMLElement>('article[data-proxy-root]')
    await expect.poll(() => document.activeElement === updatedPanel()?.querySelector('input')).toBe(true)
    expect(updatedPanel()?.dataset.proxyAttribute).toBe('updated')
    expect(onOpenAutoFocus).toHaveBeenCalledTimes(openedCount + 1)
    expect(onOpenAutoFocus.mock.lastCall?.[0].target).toBe(updatedPanel())
})


it.each(variants)('$name transfers modal isolation between retained dialogs and their backdrops', async ({ Component }) => {
    const open = [ref(false), ref(false)]
    const outsideClicks = vi.fn()
    const declared = document.createElement('div')
    const changed = document.createElement('div')
    declared.setAttribute('aria-hidden', 'false')
    document.body.append(declared, changed)
    onTestFinished(() => {
        declared.remove()
        changed.remove()
    })
    const wrapper = mount(defineComponent({
        setup: () => () => h('main', [
            h(Button, { id: 'stack-outside', onClick: outsideClicks }, () => '外部操作'),
            ...open.map((state, index) => h(DialogRoot, {
                open: state.value,
                'onUpdate:open': (value: boolean) => { state.value = value },
            }, () => h(Component, { forceMount: true }, () => [
                h(DialogTitle, {}, () => '模态对话框'),
                h(DialogDescription, {}, () => '堆叠模态'),
                h('input', { id: `stack-input-${index}`, 'aria-label': '模态输入' }),
            ]))),
        ]),
    }))
    onTestFinished(() => wrapper.unmount())
    const outside = wrapper.element.querySelector<HTMLElement>('#stack-outside')!
    const getInput = (index: number) => document.querySelector<HTMLInputElement>(`#stack-input-${index}`)
    open[0]!.value = true
    await expect.poll(() => document.activeElement === getInput(0)).toBe(true)
    const lowerInput = getInput(0)!
    changed.setAttribute('aria-hidden', 'true')

    open[1]!.value = true
    await expect.poll(() => document.activeElement === getInput(1)).toBe(true)
    const upperInput = getInput(1)!
    expect(upperInput.closest('[aria-hidden="true"]')).toBeNull()
    expect(lowerInput.closest('[inert]')).not.toBeNull()
    expect(pointerEvents()).toBe('none')

    await userEvent.keyboard('[Escape]')
    await expect.poll(() => document.activeElement).toBe(lowerInput)
    expect(lowerInput.closest('[aria-hidden="true"]')).toBeNull()
    expect(pointerEvents()).toBe('none')
    if (import.meta.env.MODE !== 'test') {
        expect(outside.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(upperInput.checkVisibility()).toBe(false)
    const bounds = outside.getBoundingClientRect()
    const backdrop = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    expect(backdrop?.classList.contains('bg-brutal-overlay')).toBe(true)
    await userEvent.click(backdrop!, { position: { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } })
    await expect.poll(pointerEvents).toBe('auto')
    expect(outsideClicks).not.toHaveBeenCalled()
    await userEvent.click(outside)
    expect(outsideClicks).toHaveBeenCalledTimes(1)
    expect(declared.getAttribute('aria-hidden')).toBe('false')
    expect(changed.getAttribute('aria-hidden')).toBe('true')
})

it.each([
    { initial: 'none', update: undefined },
    { initial: 'all', update: 'auto' },
])('restores owned pointer isolation after the body declares $initial', async ({ initial, update }) => {
    const style = document.body.style
    const value = style.getPropertyValue('pointer-events')
    const priority = style.getPropertyPriority('pointer-events')
    onTestFinished(() => style.setProperty('pointer-events', value, priority))
    style.setProperty('pointer-events', initial)

    const { open, input } = mountDialog(DialogContent)
    open.value = true
    await expect.poll(() => document.activeElement === input()).toBe(true)
    expect(pointerEvents()).toBe('none')
    if (update) style.setProperty('pointer-events', update, 'important')

    open.value = false
    await expect.poll(() => input()?.checkVisibility()).toBe(false)
    await expect.poll(() => style.getPropertyValue('pointer-events')).toBe(update ?? initial)
    expect(style.getPropertyPriority('pointer-events')).toBe(update ? 'important' : '')
})

it.each(variants)('$name retains application ARIA declarations during modal acquire and release', async ({ Component }) => {
    function createSentinel(value?: string) {
        const node = document.createElement('div')
        if (value !== undefined) node.setAttribute('aria-hidden', value)
        document.body.append(node)
        onTestFinished(() => node.remove())
        return node
    }

    const declaredFalse = createSentinel('false')
    const declaredTrue = createSentinel('true')
    const changedFalse = createSentinel()
    const changedTrue = createSentinel()
    const removed = createSentinel('false')
    const untouched = createSentinel()
    const { open, input } = mountDialog(Component)
    open.value = true
    await expect.poll(() => document.activeElement === input()).toBe(true)
    if (import.meta.env.MODE !== 'test') {
        expect(declaredFalse.getAttribute('aria-hidden')).toBe('true')
        expect(changedTrue.getAttribute('aria-hidden')).toBe('true')
    }
    changedFalse.setAttribute('aria-hidden', 'false')
    changedTrue.setAttribute('aria-hidden', 'true')
    removed.removeAttribute('aria-hidden')

    open.value = false
    await expect.poll(pointerEvents).toBe('auto')
    expect(declaredFalse.getAttribute('aria-hidden')).toBe('false')
    expect(declaredTrue.getAttribute('aria-hidden')).toBe('true')
    expect(changedFalse.getAttribute('aria-hidden')).toBe('false')
    expect(changedTrue.getAttribute('aria-hidden')).toBe('true')
    expect(removed.getAttribute('aria-hidden')).toBeNull()
    expect(untouched.getAttribute('aria-hidden')).toBeNull()
})
