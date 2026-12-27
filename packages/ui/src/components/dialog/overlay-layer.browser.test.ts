import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DialogDescription, DialogRoot, DialogTitle, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { page, userEvent } from 'vitest/browser'
import '../../../dist/styles.css'
import OverlayLayerTestFixture from '@/test/fixtures/OverlayLayerTestFixture.vue'
import NestedDialogTestFixture from '@/test/fixtures/NestedDialogTestFixture.vue'
import { mount } from '@/test/browser-mount'
import DialogContent from './DialogContent.vue'
import MessageBox from '../message-box/MessageBox.vue'
import PopoverContent from '../popover/PopoverContent.vue'
import { showDialog } from './functional'
import { showConfirm, showMessageBox } from '../message-box/functional'
import { destroyAllOverlays } from '@/lib/render-imperative'
import { useModalOverlayLayer } from '@/lib/overlay-layer'
import { readHighestModalLayer } from '@/lib/modal-layer-stack'

const OVERLAY_SETTLE_DURATION_MS = 100
const RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX = 768
const NARROW_VIEWPORT_WIDTH_PX = RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX - 1
const WIDE_VIEWPORT_WIDTH_PX = RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX
const TEST_VIEWPORT_HEIGHT_PX = 900
const RESPONSIVE_DIALOG_LAYER_VALUE = 5000
const RESPONSIVE_POPOVER_LAYER_VALUE = 6200
const LIVE_POPOVER_LAYER_VALUE = 3500

interface OverlayLayerFixtureVm {
    dialogOpen: boolean
    popoverOpen: boolean
    dropdownOpen: boolean
    tooltipOpen: boolean
    selectOpen: boolean
    selectPosition: 'popper' | 'item-aligned'
    sheetOpen: boolean
    sheetPopoverOpen: boolean
    alertOpen: boolean
    alertPopoverOpen: boolean
    longMenuOpen: boolean
}

describe('Overlay Layer Browser Integration (Chromium)', () => {
    let host: HTMLDivElement | null = null
    let activeWrapper: ReturnType<typeof mount> | null = null
    let originalViewport: { width: number; height: number } | null = null
    let responsiveLayerStyle: HTMLStyleElement | null = null

    beforeEach(() => {
        host = document.createElement('div')
        document.body.appendChild(host)
    })

    afterEach(async () => {
        destroyAllOverlays()
        activeWrapper?.unmount()
        activeWrapper = null
        if (host?.parentNode) {
            host.parentNode.removeChild(host)
            host = null
        }
        responsiveLayerStyle?.remove()
        responsiveLayerStyle = null
        if (originalViewport) {
            await page.viewport(originalViewport.width, originalViewport.height)
            originalViewport = null
        }
        document.body.style.overflow = ''
        document.body.style.pointerEvents = ''
        layerTokenValues?.forEach((value, token) => {
            if (value) {
                document.documentElement.style.setProperty(token, value)
            } else {
                document.documentElement.style.removeProperty(token)
            }
        })
        layerTokenValues = null
    })

    it('shares the touch click listener across nested surfaces until the last owner closes', async () => {
        const touch = vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(1)
        const root = document.documentElement
        const add = vi.spyOn(root, 'addEventListener')
        const remove = vi.spyOn(root, 'removeEventListener')
        const clicks = () => add.mock.calls.filter(([name]) => name === 'click')

        try {
            activeWrapper = mount(OverlayLayerTestFixture, { attachTo: host! })
            const vm = activeWrapper.vm as unknown as OverlayLayerFixtureVm
            await nextTick()
            expect(clicks()).toHaveLength(0)

            vm.dialogOpen = true
            await expect.poll(() => clicks().length).toBe(1)
            const listener = clicks()[0]![1]
            const releases = () => remove.mock.calls.filter(([name, fn]) => name === 'click' && fn === listener)

            vm.popoverOpen = true
            await expect.poll(() => document.querySelector('[data-testid="nested-popover-content"]')).toBeTruthy()
            expect(clicks()).toHaveLength(1)
            vm.popoverOpen = false
            await nextTick()
            expect(releases()).toHaveLength(0)

            vm.dialogOpen = false
            await nextTick()
            expect(releases()).toHaveLength(1)
            vm.dialogOpen = true
            await expect.poll(() => clicks().length).toBe(2)
            activeWrapper.unmount()
            activeWrapper = null
            expect(releases()).toHaveLength(2)
        } finally {
            add.mockRestore()
            remove.mockRestore()
            touch.mockRestore()
        }
    })

    it('places each portaled floating surface above its owning dialog', async () => {
        activeWrapper = mount(OverlayLayerTestFixture, { attachTo: host! })
        const vm = activeWrapper.vm as unknown as OverlayLayerFixtureVm
        vm.dialogOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))

        const modal = document.querySelector<HTMLElement>('[data-testid="dialog-modal-content"]')
        const overlay = [...document.querySelectorAll<HTMLElement>('.z-dialog')]
            .find(element => element.classList.contains('bg-brutal-overlay'))
        expect(modal).not.toBeNull()
        expect(overlay).toBeDefined()

        const floatingCases = [
            { state: 'popoverOpen' as const, testId: 'nested-popover-content' },
            { state: 'dropdownOpen' as const, testId: 'nested-dropdown-content' },
            { state: 'tooltipOpen' as const, testId: 'nested-tooltip-content' },
            { state: 'selectOpen' as const, testId: 'nested-select-content', position: 'popper' as const },
            { state: 'selectOpen' as const, testId: 'nested-select-content', position: 'item-aligned' as const },
        ]

        for (const floatingCase of floatingCases) {
            if ('position' in floatingCase && floatingCase.position) vm.selectPosition = floatingCase.position
            vm[floatingCase.state] = true
            await nextTick()
            await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))

            const content = document.querySelector<HTMLElement>(`[data-testid="${floatingCase.testId}"]`)
            expect(content).not.toBeNull()
            const modalLayer = readZIndex(modal!)
            const floatingLayer = readZIndex(content!)
            expect(modalLayer).toBeGreaterThan(0)
            expect(readZIndex(overlay!)).toBe(modalLayer)
            expect(floatingLayer).toBeGreaterThan(modalLayer)

            vm[floatingCase.state] = false
            await nextTick()
            await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        }

        vm.dialogOpen = false
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        vm.sheetOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        vm.sheetPopoverOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        expectNestedLayer('sheet-modal-content', 'sheet-popover-content')

        vm.sheetOpen = false
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        vm.alertOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        vm.alertPopoverOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        expectNestedLayer('alert-modal-content', 'alert-popover-content')
    })

    it('places a nested dialog above its parent dialog', async () => {
        activeWrapper = mount(NestedDialogTestFixture, { attachTo: host! })
        const vm = activeWrapper.vm as unknown as { outerOpen: boolean; innerOpen: boolean }
        vm.outerOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
        vm.innerOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))

        const outerLayer = readZIndex(document.querySelector<HTMLElement>('#outer-content')!.parentElement!)
        const innerLayer = readZIndex(document.querySelector<HTMLElement>('#inner-content')!.parentElement!)
        expect(innerLayer).toBeGreaterThan(outerLayer)
    })

    it('accepts a pointer confirmation above an open two-level declarative dialog', async () => {
        activeWrapper = mount(NestedDialogTestFixture, { attachTo: host! })
        await userEvent.click(host!.querySelector<HTMLElement>('#outer-trigger')!)
        await userEvent.click(document.getElementById('inner-trigger')!)
        await settleOverlay()
        const nestedDialog = document.getElementById('inner-content')!.closest<HTMLElement>('[role="dialog"]')!
        const confirmInvoker = document.getElementById('inner-popover-trigger')!
        confirmInvoker.focus()
        const result = showConfirm({ title: '混合确认', confirmButtonText: '确认混合操作' })
        await nextTick()
        const message = document.querySelector<HTMLElement>('[data-brutx-portal="message-box"]')!
        await expect.poll(() => readZIndex(message)).toBeGreaterThan(readZIndex(nestedDialog))
        expect(readZIndex(message.previousElementSibling as HTMLElement)).toBe(readZIndex(message))
        await expect.poll(() => message.contains(document.activeElement)).toBe(true)

        await page.getByRole('button', { name: '确认混合操作' }).click()
        await expect(result).resolves.toBe(true)
        await expect.poll(() => document.activeElement).toBe(confirmInvoker)
        await expect.poll(() => document.body.contains(message)).toBe(false)

        const cancelResult = showConfirm({ title: '键盘确认' })
        await expect.poll(() => document.querySelector('[data-brutx-portal="message-box"][data-state="open"]')
            ?.contains(document.activeElement)).toBe(true)
        await userEvent.keyboard('[Escape]')
        await expect(cancelResult).resolves.toBe(false)
        await expect.poll(() => document.activeElement).toBe(confirmInvoker)
        expect(nestedDialog.getAttribute('data-state')).toBe('open')
    })

    it('orders a declaration opened from a second app after an explicit imperative layer', async () => {
        const explicitLayer = 2400
        const imperative = showDialog({
            title: '命令式对话框',
            description: '已有模态',
            zIndex: explicitLayer,
        })
        await nextTick()
        const imperativeContent = document.querySelector<HTMLElement>('[role="dialog"]')!
        expect(readZIndex(imperativeContent)).toBe(explicitLayer)

        activeWrapper = mount(defineComponent({
            setup: () => () => h(DialogRoot, { defaultOpen: true }, () => h(DialogContent, {
                'data-testid': 'other-app-dialog',
            }, () => [
                h(DialogTitle, () => '第二个应用'),
                h(DialogDescription, () => '后打开的声明式模态'),
            ])),
        }), { attachTo: host! })
        await nextTick()
        const declaration = document.querySelector<HTMLElement>('[data-testid="other-app-dialog"]')!
        await expect.poll(() => readZIndex(declaration)).toBeGreaterThan(explicitLayer)
        expect(readZIndex(imperativeContent.previousElementSibling as HTMLElement)).toBe(explicitLayer)
        await expect.poll(() => declaration.contains(document.activeElement)).toBe(true)
        await userEvent.keyboard('[Escape]')
        await expect.poll(() => document.body.contains(declaration)).toBe(false)
        expect(imperativeContent.getAttribute('data-state')).toBe('open')
        imperative.destroy()
    })

    it('keeps the higher explicit dialog interactive until its lower MessageBox can take over', async () => {
        const highLayer = 2400
        const highButtonAction = { count: 0 }
        const imperative = showDialog({
            title: '高层对话框',
            description: '高层保持可交互',
            zIndex: highLayer,
            footer: h('button', { onClick: () => highButtonAction.count++ }, '继续高层操作'),
        })
        await expect.poll(() => document.activeElement?.textContent).toBe('继续高层操作')
        const highContent = document.querySelector<HTMLElement>('[role="dialog"]')!
        const lowLayer = 800
        const next = showMessageBox({ title: '显式层级', zIndex: lowLayer })
        await nextTick()
        const message = document.querySelector<HTMLElement>('[data-brutx-portal="message-box"]')!
        expect(readZIndex(message)).toBe(lowLayer)
        expect(readZIndex(message.previousElementSibling as HTMLElement)).toBe(lowLayer)
        expect(message.inert).toBe(true)
        expect(readZIndex(highContent)).toBe(highLayer)
        expect(highContent.contains(document.activeElement)).toBe(true)
        await page.getByRole('button', { name: '继续高层操作' }).click()
        expect(highButtonAction.count).toBe(1)

        await userEvent.keyboard('[Escape]')
        await expect(imperative.promise).resolves.toEqual({ action: 'cancel' })
        await expect.poll(() => document.querySelector('[data-brutx-portal="message-box"]')
            ?.contains(document.activeElement)).toBe(true)
        await page.getByRole('button', { name: '确认', exact: true }).click()
        await expect(next.promise).resolves.toEqual({ action: 'confirm', value: undefined })
    })

    it('leaves an explicit lower Dialog inert while another higher modal stays open', async () => {
        const highLayer = 2400
        const high = showMessageBox({ title: '较高的消息框', zIndex: highLayer })
        const low = showDialog({
            title: '等待交互的对话框',
            description: '同一文档存在更高图层',
            zIndex: 800,
        })
        await nextTick()
        const pendingDialog = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')]
            .find(element => element.textContent?.includes('等待交互的对话框'))
        await expect.poll(() => pendingDialog()?.inert).toBe(true)
        await expect.poll(() => document.activeElement?.closest('[role="dialog"]')?.textContent)
            .toContain('较高的消息框')
        const top = showConfirm({ title: '更新的顶层消息框' })
        await expect.poll(() => document.activeElement?.closest('[role="dialog"]')?.textContent)
            .toContain('更新的顶层消息框')
        high.destroy()
        await nextTick()
        expect(pendingDialog()?.inert).toBe(true)
        await userEvent.keyboard('[Escape]')
        await expect(top).resolves.toBe(false)
        await expect.poll(() => pendingDialog()?.contains(document.activeElement)).toBe(true)
        await userEvent.keyboard('[Escape]')
        await expect(low.promise).resolves.toEqual({ action: 'cancel' })
    })

    it('registers the MessageBox root inside a nonmodal Dialog', async () => {
        const declarationLayer = 2400
        activeWrapper = mount(defineComponent({
            setup: () => () => h(DialogRoot, { defaultOpen: true, modal: false }, () => h(DialogContent, {}, () => [
                h(DialogTitle, () => '非模态容器'),
                h(DialogDescription, () => '容器内有模态'),
                h(MessageBox, { title: '声明式消息框', zIndex: declarationLayer }),
            ])),
        }), { attachTo: host! })
        await expect.poll(() => document.querySelectorAll('[data-brutx-portal="message-box"]').length).toBe(1)
        const result = showMessageBox({ title: '后开的消息框', confirmButtonText: '确认后开的模态' })
        await nextTick()
        const panels = document.querySelectorAll<HTMLElement>('[data-brutx-portal="message-box"]')
        expect(readZIndex(panels[0]!)).toBe(declarationLayer)
        await expect.poll(() => readZIndex(panels[1]!)).toBeGreaterThan(declarationLayer)
        await page.getByRole('button', { name: '确认后开的模态' }).click()
        await expect(result.promise).resolves.toEqual({ action: 'confirm', value: undefined })
    })

    it.each([
        { label: 'the invoking Popover button', keepInvoker: true },
        { label: 'the active dialog when the invoking button disappeared', keepInvoker: false },
    ])('restores imperative focus to $label', async ({ keepInvoker }) => {
        let result: Promise<boolean> | undefined
        const showInvoker = ref(true)
        activeWrapper = mount(defineComponent({
            setup: () => () => h(DialogRoot, { defaultOpen: true }, () => h(DialogContent, {
                'data-testid': 'popover-invoker-dialog',
            }, () => [
                h(DialogTitle, () => '模态中的气泡'),
                h(DialogDescription, () => '从气泡调用确认'),
                h(PopoverRoot, {}, () => [
                    h(PopoverTrigger, () => '打开气泡'),
                    h(PopoverContent, {}, () => showInvoker.value ? h('button', {
                        'data-testid': 'popover-confirm-invoker',
                        onClick: () => { result = showConfirm({ title: '气泡确认' }) },
                    }, '打开气泡确认') : null),
                ]),
            ])),
        }), { attachTo: host! })

        await page.getByRole('button', { name: '打开气泡', exact: true }).click()
        const popoverButton = page.getByRole('button', { name: '打开气泡确认' })
        await popoverButton.click()
        await expect.poll(() => document.querySelector('[data-brutx-portal="message-box"]')
            ?.contains(document.activeElement)).toBe(true)
        showInvoker.value = keepInvoker
        await nextTick()
        await userEvent.keyboard('[Escape]')
        await expect(result).resolves.toBe(false)
        const focusTestId = keepInvoker ? 'popover-confirm-invoker' : 'popover-invoker-dialog'
        await expect.poll(() => document.activeElement?.getAttribute('data-testid')).toBe(focusTestId)
    })

    it('reads active layers from their owner document and releases them on unmount', async () => {
        const frame = document.createElement('iframe')
        host!.appendChild(frame)
        const frameDocument = frame.contentDocument!
        const frameMount = frameDocument.body.appendChild(frameDocument.createElement('div'))
        const frameLayer = 12000
        const frameWrapper = mount(defineComponent({
            setup() {
                const modalLayer = useModalOverlayLayer()
                return () => h('div', { ref: modalLayer.ref, style: { position: 'fixed', zIndex: frameLayer } })
            },
        }), { attachTo: frameMount })
        try {
            expect(readHighestModalLayer(frameDocument)).toBe(frameLayer)
            expect(readHighestModalLayer(document)).toBeNull()
            const first = showDialog({ title: '主文档弹层', description: '主文档层级' })
            const second = showMessageBox({ title: '同一轮打开' })
            await nextTick()
            const mainDialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')]
                .find(element => element.textContent?.includes('主文档弹层'))!
            const message = document.querySelector<HTMLElement>('[data-brutx-portal="message-box"]')!
            await expect.poll(() => readZIndex(message)).toBeGreaterThan(readZIndex(mainDialog))
            expect(readZIndex(mainDialog)).toBeLessThan(frameLayer)
            first.destroy()
            second.destroy()
            expect(readHighestModalLayer(document)).toBeNull()
            expect(readHighestModalLayer(frameDocument)).toBe(frameLayer)
        } finally {
            frameWrapper.unmount()
        }
        expect(readHighestModalLayer(frameDocument)).toBeNull()
    })

    it('updates nested modal and popper layers when responsive tokens change', async () => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(NARROW_VIEWPORT_WIDTH_PX, TEST_VIEWPORT_HEIGHT_PX)

        responsiveLayerStyle = document.createElement('style')
        responsiveLayerStyle.textContent = `
            @media (min-width: ${RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX}px) {
                :root {
                    --z-index-dialog: ${RESPONSIVE_DIALOG_LAYER_VALUE};
                    --z-index-popover: ${RESPONSIVE_POPOVER_LAYER_VALUE};
                }
            }
        `
        document.head.appendChild(responsiveLayerStyle)

        expect(window.matchMedia(`(min-width: ${RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX}px)`).matches).toBe(false)

        activeWrapper = mount(NestedDialogTestFixture, { attachTo: host! })
        const vm = activeWrapper.vm as unknown as {
            outerOpen: boolean
            innerOpen: boolean
            innerPopoverOpen: boolean
            rootPopoverOpen: boolean
        }
        vm.rootPopoverOpen = true
        await nextTick()
        await settleOverlay()
        vm.outerOpen = true
        await nextTick()
        await settleOverlay()
        vm.innerOpen = true
        await nextTick()
        await settleOverlay()
        vm.innerPopoverOpen = true
        await nextTick()
        await settleOverlay()

        const outer = document.querySelector<HTMLElement>('#outer-content')!.parentElement!
        const inner = document.querySelector<HTMLElement>('#inner-content')!.parentElement!
        const innerPopover = document.querySelector<HTMLElement>('[data-testid="inner-dialog-popover"]')!
        const positioner = innerPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!
        const rootPopover = document.querySelector<HTMLElement>('[data-testid="root-popover-content"]')!
        const rootPositioner = rootPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!
        const overlays = [...document.querySelectorAll<HTMLElement>('.bg-brutal-overlay')]
        const outerOverlay = overlays.find(overlay => readZIndex(overlay) === readZIndex(outer))
        const innerOverlay = overlays.find(overlay => readZIndex(overlay) === readZIndex(inner))

        expect(readZIndex(outer)).toBeGreaterThan(0)
        expect(outerOverlay).toBeDefined()
        expect(innerOverlay).toBeDefined()
        expect(readZIndex(outerOverlay!)).toBe(readZIndex(outer))
        expect(readZIndex(innerOverlay!)).toBe(readZIndex(inner))
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(positioner)).toBe(readZIndex(innerPopover))
        expect(readZIndex(rootPositioner)).toBe(readZIndex(rootPopover))

        await page.viewport(WIDE_VIEWPORT_WIDTH_PX, TEST_VIEWPORT_HEIGHT_PX)
        await settleOverlay()

        expect(window.matchMedia(`(min-width: ${RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX}px)`).matches).toBe(true)
        expect(readZIndex(outer)).toBe(RESPONSIVE_DIALOG_LAYER_VALUE)
        expect(readZIndex(outerOverlay!)).toBe(readZIndex(outer))
        expect(readZIndex(innerOverlay!)).toBe(readZIndex(inner))
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(positioner)).toBe(readZIndex(innerPopover))
        expect(readZIndex(rootPopover)).toBe(RESPONSIVE_POPOVER_LAYER_VALUE)
        expect(readZIndex(rootPositioner)).toBe(readZIndex(rootPopover))
    })

    it('tracks the positioner after a root popover opens through its trigger', async () => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(NARROW_VIEWPORT_WIDTH_PX, TEST_VIEWPORT_HEIGHT_PX)
        responsiveLayerStyle = document.createElement('style')
        responsiveLayerStyle.textContent = `
            @media (min-width: ${RESPONSIVE_DIALOG_LAYER_BREAKPOINT_PX}px) {
                :root { --z-index-popover: ${RESPONSIVE_POPOVER_LAYER_VALUE}; }
            }
        `
        document.head.appendChild(responsiveLayerStyle)
        activeWrapper = mount(NestedDialogTestFixture, { attachTo: host! })

        await userEvent.click(host!.querySelector<HTMLElement>('#root-popover-trigger')!)
        await settleOverlay()
        const content = document.querySelector<HTMLElement>('[data-testid="root-popover-content"]')!
        const positioner = content.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!
        expect(readZIndex(positioner)).toBe(readZIndex(content))

        const tokenName = '--z-index-popover'
        layerTokenValues = new Map([[tokenName, document.documentElement.style.getPropertyValue(tokenName)]])
        document.documentElement.style.setProperty(tokenName, String(LIVE_POPOVER_LAYER_VALUE))
        await settleOverlay()
        expect(readZIndex(content)).toBe(LIVE_POPOVER_LAYER_VALUE)
        expect(readZIndex(positioner)).toBe(readZIndex(content))
        document.documentElement.style.removeProperty(tokenName)

        await page.viewport(WIDE_VIEWPORT_WIDTH_PX, TEST_VIEWPORT_HEIGHT_PX)
        await settleOverlay()
        expect(readZIndex(content)).toBe(RESPONSIVE_POPOVER_LAYER_VALUE)
        expect(readZIndex(positioner)).toBe(readZIndex(content))

        await userEvent.keyboard('[Escape]')
        await expect.poll(() => document.querySelector('[data-testid="root-popover-content"]')).toBeNull()
        await userEvent.click(host!.querySelector<HTMLElement>('#root-popover-trigger')!)
        await settleOverlay()
        const reopenedContent = document.querySelector<HTMLElement>('[data-testid="root-popover-content"]')!
        const reopenedPositioner = reopenedContent.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!
        document.documentElement.style.setProperty(tokenName, String(LIVE_POPOVER_LAYER_VALUE))
        await settleOverlay()
        expect(readZIndex(reopenedContent)).toBe(LIVE_POPOVER_LAYER_VALUE)
        expect(readZIndex(reopenedPositioner)).toBe(readZIndex(reopenedContent))
    })

    it('preserves CSS tokens and follows live modal class and style changes', async () => {
        const tokenNames = ['--z-index-dialog', '--z-index-popover']
        layerTokenValues = new Map(tokenNames.map(token => [
            token,
            document.documentElement.style.getPropertyValue(token),
        ]))
        document.documentElement.style.setProperty('--z-index-dialog', '3123')
        document.documentElement.style.setProperty('--z-index-popover', '4321')

        activeWrapper = mount(NestedDialogTestFixture, { attachTo: host! })
        const vm = activeWrapper.vm as unknown as {
            outerOpen: boolean
            innerOpen: boolean
            innerPopoverOpen: boolean
            rootPopoverOpen: boolean
        }
        vm.rootPopoverOpen = true
        await nextTick()
        await settleOverlay()

        const rootPopover = document.querySelector<HTMLElement>('[data-testid="root-popover-content"]')
        expect(rootPopover).not.toBeNull()
        expect(rootPopover!.style.getPropertyValue('--z-index-popover')).toBe('')
        expect(readZIndex(rootPopover!)).toBe(4321)

        vm.outerOpen = true
        await nextTick()
        await settleOverlay()
        vm.innerOpen = true
        await nextTick()
        await settleOverlay()
        vm.innerPopoverOpen = true
        await nextTick()
        await settleOverlay()

        const outer = document.querySelector<HTMLElement>('#outer-content')!.parentElement!
        const inner = document.querySelector<HTMLElement>('#inner-content')!.parentElement!
        const innerPopover = document.querySelector<HTMLElement>('[data-testid="inner-dialog-popover"]')!
        const outerOverlay = [...document.querySelectorAll<HTMLElement>('.bg-brutal-overlay')]
            .find(element => readZIndex(element) === readZIndex(outer))

        expect(readZIndex(outer)).toBe(3123)
        expect(outerOverlay).toBeDefined()
        expect(readZIndex(outerOverlay!)).toBe(readZIndex(outer))
        expect(outer.style.getPropertyValue('--z-index-dialog')).toBe('')
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(innerPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!)).toBe(readZIndex(innerPopover))

        outer.style.setProperty('--z-index-dialog', '3333')
        await settleOverlay()
        expect(readZIndex(outer)).toBe(3333)
        expect(readZIndex(outerOverlay!)).toBe(readZIndex(outer))
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(innerPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!)).toBe(readZIndex(innerPopover))

        outer.classList.remove('z-dialog')
        outer.classList.add('z-toast')
        await settleOverlay()
        expect(readZIndex(outer)).toBe(10010)
        expect(readZIndex(outerOverlay!)).toBe(readZIndex(outer))
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(innerPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!)).toBe(readZIndex(innerPopover))

        outer.style.zIndex = '12000'
        await settleOverlay()
        expect(readZIndex(outer)).toBe(12000)
        expect(readZIndex(outerOverlay!)).toBe(readZIndex(outer))
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(innerPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!)).toBe(readZIndex(innerPopover))

        outer.style.removeProperty('z-index')
        outer.classList.remove('z-toast')
        outer.classList.add('z-dialog')
        outer.style.removeProperty('--z-index-dialog')
        document.documentElement.style.setProperty('--z-index-dialog', '5000')
        await settleOverlay()
        expect(readZIndex(outer)).toBe(5000)
        expect(readZIndex(inner)).toBeGreaterThan(readZIndex(outer))
        expect(readZIndex(innerPopover)).toBeGreaterThan(readZIndex(inner))
        expect(readZIndex(innerPopover.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!)).toBe(readZIndex(innerPopover))
    })

    it('constrains a long dropdown to Reka UI available height with an internal scroll area', async () => {
        activeWrapper = mount(OverlayLayerTestFixture, { attachTo: host! })
        const vm = activeWrapper.vm as unknown as OverlayLayerFixtureVm
        vm.longMenuOpen = true
        await nextTick()
        await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))

        const content = document.querySelector<HTMLElement>('[data-testid="long-dropdown-content"]')
        expect(content).not.toBeNull()
        expect(content?.classList.contains('overflow-y-auto')).toBe(true)
        expect(content?.classList.contains('max-h-[var(--reka-dropdown-menu-content-available-height)]')).toBe(true)
        expect(content?.getAttribute('style')).toContain('--reka-dropdown-menu-content-available-height')
        const availableHeight = Number.parseFloat(
            window.getComputedStyle(content!).getPropertyValue('--reka-popper-available-height')
        )
        expect(availableHeight).toBeGreaterThan(0)
        expect(availableHeight).toBeLessThanOrEqual(window.innerHeight)

    })
})

function expectNestedLayer(modalTestId: string, floatingTestId: string): void {
    const modal = document.querySelector<HTMLElement>(`[data-testid="${modalTestId}"]`)
    const floating = document.querySelector<HTMLElement>(`[data-testid="${floatingTestId}"]`)
    expect(modal).not.toBeNull()
    expect(floating).not.toBeNull()
    expect(readZIndex(floating!)).toBeGreaterThan(readZIndex(modal!))
}

let layerTokenValues: Map<string, string> | null = null

function readZIndex(element: HTMLElement): number {
    return Number(window.getComputedStyle(element).zIndex)
}

async function settleOverlay(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, OVERLAY_SETTLE_DURATION_MS))
    await nextTick()
}
