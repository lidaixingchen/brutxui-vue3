import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, Teleport } from 'vue'
import {
    AlertDialogCancel, AlertDialogRoot, AlertDialogTrigger,
    DialogDescription, DialogRoot, DialogTitle, DialogTrigger,
    PopoverRoot, PopoverTrigger,
} from 'reka-ui'
import AlertDialogContent from '@/components/alert-dialog/AlertDialogContent.vue'
import DialogContent from '@/components/dialog/DialogContent.vue'
import DialogEnhanced from '@/components/dialog/DialogEnhanced.vue'
import PopoverContent from '@/components/popover/PopoverContent.vue'
import SheetContent from '@/components/sheet/SheetContent.vue'
import { mount } from '@/test/browser-mount'
import '../../dist/styles.css'
import PortalThemeTestFixture from './fixtures/PortalThemeTestFixture.vue'

let wrapper: ReturnType<typeof mount> | undefined
let rootWasDark = false

async function settleThemeMutation() {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await nextTick()
}

function expectOverlayMatchesTrigger(name: string) {
    const trigger = document.getElementById(`${name}-trigger`)
    const content = document.querySelector<HTMLElement>(`[data-theme-content="${name}"]`)
    expect(trigger).not.toBeNull()
    expect(content).not.toBeNull()

    const triggerStyle = getComputedStyle(trigger!)
    const contentStyle = getComputedStyle(content!)
    expect(contentStyle.backgroundColor).toBe(triggerStyle.backgroundColor)
    expect(contentStyle.color).toBe(triggerStyle.color)
    expect(contentStyle.borderTopWidth).toBe(triggerStyle.borderTopWidth)
    expect(contentStyle.borderRadius).toBe(triggerStyle.borderRadius)
    expect(contentStyle.direction).toBe(triggerStyle.direction)
}

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    document.documentElement.classList.toggle('dark', rootWasDark)
})

describe('portal theme inheritance', () => {
    it('弹层随局部排版方向更新，内容显式指定方向时保留内容设置', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        wrapper = mount(PortalThemeTestFixture)
        await nextTick()
        const scope = document.getElementById('pastel-scope')!
        const override = document.querySelector<HTMLElement>('[data-theme-content="pastel-override"]')!
        override.dir = 'ltr'
        scope.dir = 'rtl'
        await settleThemeMutation()
        expectOverlayMatchesTrigger('pastel-popover')
        expect(getComputedStyle(override).direction).toBe('ltr')
        scope.style.direction = 'ltr'
        await settleThemeMutation()
        expectOverlayMatchesTrigger('pastel-popover')
        scope.style.removeProperty('direction')
        await settleThemeMutation()
        expectOverlayMatchesTrigger('pastel-popover')
        scope.removeAttribute('dir')
        await settleThemeMutation()
        expectOverlayMatchesTrigger('pastel-popover')
    })

    it('keeps Popover and Select surfaces aligned with root and local themes', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture)
        await nextTick()
        for (const name of [
            'root-popover',
            'root-select',
            'pastel-popover',
            'pastel-select',
            'mono-popover',
            'mono-select',
        ]) {
            expectOverlayMatchesTrigger(name)
        }

        const pastel = getComputedStyle(document.getElementById('pastel-popover-trigger')!)
        const mono = getComputedStyle(document.getElementById('mono-popover-trigger')!)
        expect(pastel.backgroundColor).toBe('rgb(22, 22, 30)')
        expect(pastel.color).toBe('rgb(240, 240, 245)')
        expect(pastel.borderTopWidth).toBe('2px')
        expect(pastel.borderRadius).toBe('8px')
        expect(mono.borderTopWidth).toBe('4px')
        expect(mono.borderRadius).toBe('0px')
        expect(pastel.backgroundColor).not.toBe(mono.backgroundColor)
    })

    it('updates open portal themes when ancestor classes and tokens change', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture)

        const scope = document.getElementById('pastel-scope')!
        scope.className = 'theme-mono'
        scope.style.setProperty('--brutal-bg', '#123456')
        scope.style.setProperty('--brutal-fg', '#fafafa')
        scope.style.setProperty('--brutal-border-width', '6px')
        scope.style.setProperty('--brutal-radius', '13px')
        await settleThemeMutation()

        expectOverlayMatchesTrigger('pastel-popover')
        expectOverlayMatchesTrigger('pastel-select')
        const content = document.querySelector<HTMLElement>('[data-theme-content="pastel-popover"]')!
        expect(getComputedStyle(content).backgroundColor).toBe('rgb(18, 52, 86)')
        expect(getComputedStyle(content).borderTopWidth).toBe('6px')
        expect(getComputedStyle(content).borderRadius).toBe('13px')
    })

    it('follows the same trigger through Teleport moves and observes its destination scope', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        const originColor = '#123456'
        const destinationColor = '#abcdef'
        const updatedDestinationColor = '#135724'
        const scope = ref('#portal-origin')
        wrapper = mount(defineComponent({
            setup: () => () => h('div', [
                h('div', { id: 'portal-origin', class: 'theme-pastel dark', style: { '--brutal-bg': originColor } }),
                h('div', { id: 'portal-destination', class: 'theme-mono', style: { '--brutal-bg': destinationColor } }),
                h(PopoverRoot, { open: true }, () => [
                    h(Teleport, { to: scope.value, defer: true }, [
                        h(PopoverTrigger, { 'data-testid': 'moving-trigger' }, () => '移动触发器'),
                    ]),
                    h(PopoverContent, { 'data-testid': 'moving-trigger-content' }, () => '弹层内容'),
                ]),
            ]),
        }))

        await nextTick()
        const readTrigger = () => document.querySelector<HTMLElement>('[data-testid="moving-trigger"]')
        const trigger = readTrigger()!
        const content = document.querySelector<HTMLElement>('[data-testid="moving-trigger-content"]')!
        const host = content.parentElement!
        const token = () => getComputedStyle(content).getPropertyValue('--brutal-bg').trim()
        await expect.poll(token).toBe(originColor)
        expect(host.classList.contains('dark')).toBe(true)

        scope.value = '#portal-destination'
        await nextTick()
        expect(readTrigger()).toBe(trigger)
        expect(trigger.parentElement?.id).toBe('portal-destination')
        await expect.poll(token).toBe(destinationColor)
        expect(host.classList.contains('dark')).toBe(false)
        expect(host.classList.contains('theme-mono')).toBe(true)
        expect(host.classList.contains('theme-pastel')).toBe(false)

        trigger.parentElement!.style.setProperty('--brutal-bg', updatedDestinationColor)
        await expect.poll(token).toBe(updatedDestinationColor)
        document.getElementById('portal-origin')!.style.setProperty('--brutal-bg', '#246813')
        await settleThemeMutation()
        expect(token()).toBe(updatedDestinationColor)
    })

    it('keeps content class and inline token overrides above inherited theme values', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture)
        await nextTick()

        const content = document.querySelector<HTMLElement>('[data-theme-content="pastel-override"]')!
        const style = getComputedStyle(content)
        expect(style.backgroundColor).toBe('rgb(17, 34, 51)')
        expect(style.color).toBe('rgb(78, 90, 123)')
        expect(style.borderTopWidth).toBe('5px')
        expect(style.borderRadius).toBe('14px')
    })

    it('inherits root dark mode for portals anchored outside the root element', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture)

        document.documentElement.classList.add('dark')
        await settleThemeMutation()

        expectOverlayMatchesTrigger('root-popover')
        expectOverlayMatchesTrigger('root-select')
    })

    it('preserves local scope through a nested Popover portal', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture)
        await nextTick()

        expectOverlayMatchesTrigger('nested-popover')
    })

    it('closes Popover with Escape and restores focus to its trigger', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture, { props: { showAll: false } })
        const trigger = document.getElementById('mono-popover-trigger')!
        await userEvent.click(trigger)
        const panel = document.querySelector<HTMLElement>('[data-theme-content="mono-popover"]')!
        await expect.poll(() => panel.contains(document.activeElement)).toBe(true)

        await userEvent.keyboard('{Escape}')
        await nextTick()

        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        await expect.poll(() => document.activeElement).toBe(trigger)
    })

    it('inherits scoped themes when ColorPicker content opens and reopens', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture, { props: { showAll: false } })
        const trigger = document.querySelector<HTMLElement>('#color-picker-scope [aria-haspopup="dialog"]')!
        for (let opening = 0; opening < 2; opening++) {
            await userEvent.click(trigger)
            await expect.poll(() => document.querySelector('.z-popover [role="slider"]')).not.toBeNull()
            const panel = document.querySelector('.z-popover [role="slider"]')!.closest('[role="dialog"]')!
            await expect.poll(() => getComputedStyle(panel).getPropertyValue('--brutal-bg').trim()).toBe(
                getComputedStyle(trigger).getPropertyValue('--brutal-bg').trim(),
            )
            await userEvent.keyboard('{Escape}')
            await expect.poll(() => document.querySelector('.z-popover [role="slider"]')).toBeNull()
        }
    })

    it('inherits themes when initially closed Popover and Select portals open and reopen', async () => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(PortalThemeTestFixture, { props: { showAll: false } })

        for (const name of ['root-popover', 'pastel-select', 'mono-select']) {
            const trigger = document.getElementById(`${name}-trigger`)!
            for (let opening = 0; opening < 2; opening++) {
                await userEvent.click(trigger)
                await expect.poll(() => {
                    expectOverlayMatchesTrigger(name)
                    return trigger.getAttribute('aria-expanded')
                }).toBe('true')
                await userEvent.keyboard('{Escape}')
                await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
                await expect.poll(() => document.querySelector(`[data-theme-content="${name}"]`)).toBeNull()
            }
        }
    })

    it.each([
        { name: 'dialog', root: DialogRoot, content: DialogContent },
        { name: 'dialog-enhanced', root: DialogRoot, content: DialogEnhanced },
        { name: 'alert-dialog', root: AlertDialogRoot, content: AlertDialogContent },
        { name: 'sheet', root: DialogRoot, content: SheetContent },
    ])('通过 open 控制的 $name 跟随声明位置的主题和排版方向', async ({ name, root, content }) => {
        rootWasDark = document.documentElement.classList.contains('dark')
        const open = ref(false)
        wrapper = mount(defineComponent(() => () => h('section', {
            class: 'theme-pastel dark',
            dir: 'rtl',
        }, [
            h(root, { open: open.value }, () => h(content, { 'data-theme-content': name }, () => [
                h(DialogTitle, null, () => '标题'),
                h(DialogDescription, null, () => '内容'),
                content === AlertDialogContent ? h(AlertDialogCancel, null, () => '返回') : null,
            ])),
        ])))

        const scope = wrapper.element as HTMLElement
        open.value = true
        await expect.poll(() => document.querySelector(`[data-theme-content="${name}"]`)).not.toBeNull()
        const panel = document.querySelector<HTMLElement>(`[data-theme-content="${name}"]`)!
        await expect.poll(() => getComputedStyle(panel).direction).toBe('rtl')
        const background = (element: HTMLElement) => getComputedStyle(element).getPropertyValue('--brutal-bg').trim()
        expect(background(panel)).toBe(background(scope))
        expect(panel.closest('.dark')).not.toBeNull()
        scope.className = 'theme-warm'
        scope.style.setProperty('--brutal-bg', '#123456')
        scope.dir = 'ltr'
        await settleThemeMutation()
        expect(getComputedStyle(panel).direction).toBe('ltr')
        expect(background(panel)).toBe(background(scope))
    })

    it.each([
        { name: 'dialog', root: DialogRoot, trigger: DialogTrigger, content: DialogContent },
        { name: 'dialog-enhanced', root: DialogRoot, trigger: DialogTrigger, content: DialogEnhanced },
        { name: 'alert-dialog', root: AlertDialogRoot, trigger: AlertDialogTrigger, content: AlertDialogContent },
        { name: 'sheet', root: DialogRoot, trigger: DialogTrigger, content: SheetContent },
    ])('inherits the trigger theme in $name content and overlay', async ({ name, root, trigger, content }) => {
        rootWasDark = document.documentElement.classList.contains('dark')
        document.documentElement.classList.remove('dark')
        wrapper = mount(defineComponent(() => () => h('section', { class: 'theme-pastel dark', dir: 'rtl' }, [
            h(root, null, () => [
                h(trigger, { id: `${name}-trigger`, class: 'portal-theme-test-trigger' }, () => 'Open'),
                h(content, { 'data-theme-content': name }, () => [
                    h(DialogTitle, null, () => 'Title'),
                    h(DialogDescription, null, () => 'Description'),
                    content === AlertDialogContent ? h(AlertDialogCancel, null, () => 'Cancel') : null,
                ]),
            ]),
        ])))

        const scope = wrapper.element as HTMLElement
        const opener = document.getElementById(`${name}-trigger`)!
        await userEvent.click(opener)

        const panel = document.querySelector<HTMLElement>(`[data-theme-content="${name}"]`)!
        const overlay = root === DialogRoot && content !== SheetContent
            ? panel.closest('[data-brutx-color-mode]')?.querySelector('[data-dialog-backdrop]')
            : panel.previousElementSibling
        expect(overlay).toBeInstanceOf(HTMLElement)
        await expect.poll(() => panel.contains(document.activeElement)).toBe(true)
        expectOverlayMatchesTrigger(name)
        expect(getComputedStyle(overlay!).getPropertyValue('--brutal-overlay')).toBe(
            getComputedStyle(opener).getPropertyValue('--brutal-overlay'),
        )

        scope.className = 'theme-warm'
        scope.style.setProperty('--brutal-bg', '#123456')
        scope.style.setProperty('--brutal-overlay', '#345678')
        await settleThemeMutation()
        expectOverlayMatchesTrigger(name)
        expect(getComputedStyle(overlay!).backgroundColor).toBe('rgb(52, 86, 120)')

        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(opener)
    })
})
