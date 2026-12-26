import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import '../../../dist/styles.css'
import { defineComponent, h, nextTick, ref } from 'vue'
import {
    DialogRoot, DialogTrigger, DropdownMenuRoot, DropdownMenuTrigger,
} from 'reka-ui'
import DialogContent from '../dialog/DialogContent.vue'
import DialogDescription from '../dialog/DialogDescription.vue'
import DialogTitle from '../dialog/DialogTitle.vue'
import { showDialog, type DialogInstance } from '../dialog/functional'
import DropdownMenuContent from '../dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuItem from '../dropdown-menu/DropdownMenuItem.vue'
import { mount } from '@/test/browser-mount'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import Tour from './Tour.vue'
import type { TourStep } from './types'
import { POPOVER_GAP_PX } from './tour-popover-position'

const NARROW_VIEWPORT = { width: 320, height: 652 }
const LARGE_FONT_SIZE = '24px'
const TARGET_SIZE = 36
const SCROLL_DELTA = 24
const TARGET_LABELS = ['First step', 'Second step']
const HOLE_EDGE_INSET = 4

let mounted: ReturnType<typeof mount> | undefined

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    vi.restoreAllMocks()
})

function mountTour(mask = true) {
    const open = ref(false)
    const current = ref(0)
    const showTour = ref(true)
    const onSkip = vi.fn()
    const onClose = vi.fn()
    const onFinish = vi.fn()
    const onOpenUpdate = vi.fn((value: boolean) => { open.value = value })
    const onStepUpdate = vi.fn((value: number) => { current.value = value })
    const targets = ['tour-first', 'tour-second']
    const steps: TourStep[] = targets.map((target, index) => ({
        target: `#${target}`,
        title: TARGET_LABELS[index],
        placement: 'bottom',
    }))
    mounted = mount(defineComponent({
        provide: { [LOCALE_INJECTION_KEY]: en },
        setup: () => () => h('div', {}, [
            h('button', { id: 'tour-trigger' }, 'Open tour'),
            h('input', { id: 'tour-input', value: 'abcdef' }),
            h('div', { id: 'tour-outer', style: 'height: 300px; overflow: auto' }, [
                h('div', { style: 'padding: 32px 0 180px' }, [
                    h('div', { id: 'tour-inner', style: 'height: 210px; overflow: auto' }, [
                        h('div', { style: 'padding: 80px 0 240px 200px' }, targets.map(target =>
                            h('div', { id: target, style: { width: `${TARGET_SIZE}px`, height: `${TARGET_SIZE}px` } }))),
                    ]),
                ]),
            ]),
            showTour.value ? h(Tour, {
                steps,
                mask,
                current: current.value,
                open: open.value,
                'onUpdate:open': onOpenUpdate,
                'onUpdate:current': onStepUpdate,
                onSkip,
                onClose,
                onFinish,
            }) : null,
        ]),
    }))
    const root = mounted.element
    const element = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
    return { open, current, showTour, onSkip, onClose, onFinish, onOpenUpdate, onStepUpdate, element }
}

function nextFrame(): Promise<void> {
    return new Promise(resolve => { requestAnimationFrame(() => { resolve() }) })
}

describe('Tour 会话', () => {
    it('窄屏放大字号时三项操作可完整显示且切步后保持横向位置', async () => {
        const original = { width: innerWidth, height: innerHeight, fontSize: document.documentElement.style.fontSize }
        onTestFinished(async () => {
            document.documentElement.style.fontSize = original.fontSize
            await page.viewport(original.width, original.height)
        })
        await page.viewport(NARROW_VIEWPORT.width, NARROW_VIEWPORT.height)
        document.documentElement.style.fontSize = LARGE_FONT_SIZE
        const tour = mountTour()
        tour.open.value = true
        const panel = page.getByRole('dialog')
        const next = panel.getByRole('button', { name: en.tour.next })
        await expect.element(next).toBeVisible()
        await next.click()
        const finish = panel.getByRole('button', { name: en.tour.finish })
        await expect.element(finish).toBeVisible()
        const dialog = panel.element()
        expect(dialog.scrollWidth).toBe(dialog.clientWidth)
        for (const button of dialog.querySelectorAll('button')) {
            expect(button.scrollWidth).toBe(button.clientWidth)
            expect(button.scrollHeight).toBe(button.clientHeight)
            button.focus()
            expect(dialog.scrollLeft).toBe(0)
        }
        await finish.click()
        expect(tour.onFinish).toHaveBeenCalledOnce()
    })

    it('固定目标旁的长说明可用键盘滚动，操作按钮保持可见且切步后从头阅读', async () => {
        const original = { width: innerWidth, height: innerHeight }
        onTestFinished(() => page.viewport(original.width, original.height))
        await page.viewport(NARROW_VIEWPORT.width, NARROW_VIEWPORT.height)
        const targetId = 'tour-fixed-button'
        const current = ref(0)
        const description = 'Follow the highlighted control to continue. '.repeat(24)
        const steps = TARGET_LABELS.map(title => ({ title, description, target: `#${targetId}` }))
        mounted = mount(defineComponent({
            provide: { [LOCALE_INJECTION_KEY]: en },
            setup: () => () => h('div', [
                h('button', {
                    id: targetId,
                    style: { position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' },
                }, 'Target'),
                h(Tour, { steps, current: current.value, 'onUpdate:current': (value: number) => { current.value = value } }),
            ]),
        }))
        const panel = page.getByRole('dialog')
        await expect.element(panel.getByRole('button', { name: en.tour.skip })).toHaveFocus()
        const target = page.getByRole('button', { name: 'Target' }).element()
        const rect = target.getBoundingClientRect()
        expect(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)).toBe(target)
        const content = panel.getByRole('group')
        await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
        await expect.element(content).toHaveFocus()
        await userEvent.keyboard('{End}')
        await expect.poll(() => content.element().scrollTop).toBeGreaterThan(0)
        const next = panel.getByRole('button', { name: en.tour.next })
        const button = next.element().getBoundingClientRect()
        expect(button.bottom).toBeLessThanOrEqual(panel.element().getBoundingClientRect().bottom)
        await next.click()
        await expect.element(panel.getByRole('button', { name: en.tour.finish })).toBeVisible()
        expect(content.element().scrollTop).toBe(0)
    })

    it('空白标题沿用语言包，进度与说明关联到当前步骤', async () => {
        const current = ref(0)
        const firstDescription = 'Review your draft.'
        const steps = [
            { target: '#draft', title: '  ', description: firstDescription },
            { target: '#draft', title: 'Publish' },
        ]
        mounted = mount(defineComponent({
            provide: { [LOCALE_INJECTION_KEY]: en },
            setup: () => () => h('div', [
                h('div', { id: 'draft' }, 'Draft'),
                h(Tour, { steps, current: current.value, 'onUpdate:current': (value: number) => { current.value = value } }),
            ]),
        }))
        const panel = page.getByRole('dialog')
        await expect.element(panel).toHaveAccessibleName('Tour')
        await expect.element(panel).toHaveAccessibleDescription(`Step 1 of 2 ${firstDescription}`)
        const progress = panel.getByRole('status').element()
        await panel.getByRole('button', { name: en.tour.next }).click()
        await expect.element(panel).toHaveAccessibleName('Publish')
        await expect.element(panel).toHaveAccessibleDescription('Step 2 of 2')
        expect(panel.getByRole('status').element()).toBe(progress)
        expect(progress.textContent).toContain('Step 2 of 2')
        expect(progress.textContent).toContain('Publish')
    })

    it('长按回车只进入下一步，松开后可确认结束', async () => {
        const tour = mountTour()
        tour.open.value = true
        const panel = page.getByRole('dialog')
        await expect.element(panel.getByRole('button', { name: en.tour.skip })).toHaveFocus()
        await userEvent.tab()
        await expect.element(panel.getByRole('button', { name: en.tour.next })).toHaveFocus()
        await userEvent.keyboard('{Enter>2/}')
        expect(tour.onStepUpdate.mock.calls).toEqual([[1]])
        expect(tour.onFinish).not.toHaveBeenCalled()
        await userEvent.keyboard('{Enter}')
        expect(tour.onFinish).toHaveBeenCalledTimes(1)
    })

    it('从面板焦点跳过一次并还原触发器焦点', async () => {
        const tour = mountTour()
        const trigger = tour.element('#tour-trigger')
        trigger.focus()
        tour.open.value = true

        await expect.poll(() => tour.element('[role="dialog"] button') === document.activeElement).toBe(true)
        expect(getComputedStyle(tour.element('[role="dialog"] button')).transitionProperty).toBe('all')
        await userEvent.keyboard('{Escape}')
        expect(tour.onOpenUpdate.mock.calls).toEqual([[false]])
        expect(tour.onSkip).toHaveBeenCalledTimes(1)
        expect(tour.onClose).toHaveBeenCalledTimes(1)
        await expect.poll(() => document.activeElement).toBe(trigger)
        await userEvent.keyboard('{Escape}')
        expect(tour.onSkip).toHaveBeenCalledTimes(1)
    })

    it('关闭另一个导览时保留焦点，并由拥有焦点的导览处理 Escape', async () => {
        const openA = ref(false)
        const openB = ref(false)
        const skipA = vi.fn()
        const skipB = vi.fn()
        const stepsA = [{ title: 'Tour A', target: '#opener-a' }]
        const stepsB = [{ title: 'Tour B', target: '#opener-b' }]
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { id: 'opener-a' }, 'Open A'),
                h('button', { id: 'opener-b' }, 'Open B'),
                h(Tour, { mask: false, open: openA.value, steps: stepsA, 'onUpdate:open': value => { openA.value = value }, onSkip: skipA }),
                h(Tour, { mask: false, open: openB.value, steps: stepsB, 'onUpdate:open': value => { openB.value = value }, onSkip: skipB }),
            ]),
        }))
        const root = mounted.element
        const openerA = root.querySelector<HTMLButtonElement>('#opener-a')!
        const openerB = root.querySelector<HTMLButtonElement>('#opener-b')!
        const panelButton = (title: string) => root.querySelector<HTMLButtonElement>(`[aria-label="${title}"] button`)
        const focusPanel = async (title: string) => {
            await expect.poll(() => panelButton(title)?.checkVisibility({ visibilityProperty: true })).toBe(true)
            panelButton(title)?.focus()
            expect(document.activeElement).toBe(panelButton(title))
        }

        openerA.focus()
        openA.value = true
        await focusPanel('Tour A')
        openerB.focus()
        openB.value = true
        await focusPanel('Tour B')

        openA.value = false
        await nextTick()
        expect(document.activeElement).toBe(panelButton('Tour B'))
        await userEvent.keyboard('{Escape}')
        expect(skipA).not.toHaveBeenCalled()
        expect(skipB).toHaveBeenCalledTimes(1)
        expect(document.activeElement).toBe(openerB)

        openerA.focus()
        openA.value = true
        await focusPanel('Tour A')
        openerB.focus()
        openB.value = true
        await focusPanel('Tour B')

        const panelB = root.querySelector<HTMLElement>('[aria-label="Tour B"]')!
        panelB.tabIndex = -1
        panelB.focus()
        await userEvent.keyboard('{Escape}')
        expect(skipB).toHaveBeenCalledTimes(2)
        expect(skipA).not.toHaveBeenCalled()
        expect(openA.value).toBe(true)
        expect(document.activeElement).toBe(openerB)
    })

    it('在同一选择器指向新节点后跟踪该节点的尺寸和遮罩', async () => {
        const initialHeight = 24
        const replacementHeight = 96
        const size = ref(initialHeight)
        const targetVersion = ref('initial')
        const isMatching = ref(true)
        const steps = [{ title: 'Dynamic tour', target: '#dynamic-target', placement: 'bottom' }] satisfies TourStep[]
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('div', {
                    key: targetVersion.value,
                    id: isMatching.value ? 'dynamic-target' : undefined,
                    style: { position: 'fixed', left: '200px', top: '100px', width: `${TARGET_SIZE}px`, height: `${size.value}px` },
                }),
                h(Tour, { steps }),
            ]),
        }))
        const root = mounted.element
        const target = () => root.querySelector<HTMLElement>('#dynamic-target')!
        const canvas = root.querySelector<HTMLCanvasElement>('canvas')!
        const panel = root.querySelector<HTMLElement>('[role=dialog]')!
        const rect = target().getBoundingClientRect()
        const sampleX = Math.round((rect.left + rect.width / 2) * window.devicePixelRatio)
        const holeAlphaAt = (y: number) => canvas.getContext('2d')!
            .getImageData(sampleX, Math.round(y * window.devicePixelRatio), 1, 1).data[3]
        const assertPosition = async () => {
            await expect.poll(() => panel.getBoundingClientRect().top)
                .toBe(Math.round(target().getBoundingClientRect().bottom + POPOVER_GAP_PX))
        }

        await assertPosition()
        const initialTarget = target()
        const bodyHeight = document.body.offsetHeight
        targetVersion.value = 'replacement'
        size.value = replacementHeight
        await nextTick()
        expect(target()).not.toBe(initialTarget)
        await assertPosition()

        const replacement = target()
        const oldBottom = replacement.getBoundingClientRect().bottom
        const exposedY = oldBottom + SCROLL_DELTA / 2
        expect(holeAlphaAt(exposedY)).toBeGreaterThan(0)
        size.value += SCROLL_DELTA
        await nextTick()
        expect(target()).toBe(replacement)
        expect(document.body.offsetHeight).toBe(bodyHeight)
        await assertPosition()
        expect(holeAlphaAt(exposedY)).toBe(0)

        isMatching.value = false
        await expect.poll(() => holeAlphaAt(exposedY)).toBeGreaterThan(0)
        expect(panel.getAttribute('aria-modal')).toBe('true')
        isMatching.value = true
        await expect.poll(() => holeAlphaAt(exposedY)).toBe(0)
        expect(panel.getAttribute('aria-modal')).toBeNull()
        expect(target()).toBe(replacement)
        await assertPosition()
    })

    it('保留面板按钮和无遮罩页面表单的原生键盘交互', async () => {
        const tour = mountTour(false)
        tour.open.value = true
        await expect.poll(() => tour.element('[role="dialog"] button') === document.activeElement).toBe(true)

        await userEvent.tab()
        expect(document.activeElement).toBe([...tour.element('[role="dialog"]').querySelectorAll('button')].at(-1))
        await userEvent.keyboard('{Enter}')
        expect(tour.onStepUpdate.mock.calls).toEqual([[1]])
        expect(tour.onFinish).not.toHaveBeenCalled()

        const input = tour.element<HTMLInputElement>('#tour-input')
        input.focus()
        input.setSelectionRange(3, 3)
        await userEvent.keyboard('{ArrowLeft}{Enter}{Escape}')
        expect(input.selectionStart).toBe(2)
        expect(document.activeElement).toBe(input)
        expect(tour.onStepUpdate).toHaveBeenCalledTimes(1)
        expect(tour.onSkip).not.toHaveBeenCalled()
        expect(tour.onFinish).not.toHaveBeenCalled()
    })

    it('遮罩内循环 Tab，保留当前目标的原生按键并在关闭时还原焦点', async () => {
        const open = ref(false)
        const activateBackground = vi.fn()
        const activateTarget = vi.fn()
        const steps = [{ title: 'Tour', target: '#tour-focused-target' }]
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { id: 'guided-tour-trigger', onClick: () => { open.value = true } }, '打开'),
                h('input', { id: 'tour-focused-target', value: 'abc', onClick: activateTarget }),
                h(Tour, { open: open.value, steps, 'onUpdate:open': value => { open.value = value } }),
                h('button', { id: 'tour-background', onClick: activateBackground }, '背景操作'),
            ]),
        }))
        const root = mounted.element
        const opener = root.querySelector<HTMLButtonElement>('#guided-tour-trigger')!
        const target = root.querySelector<HTMLInputElement>('#tour-focused-target')!
        const background = root.querySelector<HTMLButtonElement>('#tour-background')!

        await userEvent.click(opener)
        const buttons = root.querySelectorAll<HTMLButtonElement>('[role=dialog] button')
        await expect.poll(() => document.activeElement).toBe(buttons[0])
        expect(buttons[0].closest('[role=dialog]')?.getAttribute('aria-modal')).toBeNull()
        await userEvent.tab()
        expect(document.activeElement).toBe(buttons[1])
        await userEvent.tab()
        expect(document.activeElement).toBe(target)
        await userEvent.click(target)
        expect(activateTarget).toHaveBeenCalledTimes(1)
        target.setSelectionRange(2, 2)
        await userEvent.keyboard('{ArrowLeft}{Enter}{Escape}')
        expect(target.selectionStart).toBe(1)
        expect(open.value).toBe(true)
        background.focus()
        expect(document.activeElement).toBe(target)
        await userEvent.tab({ shift: true })
        expect(document.activeElement).toBe(buttons[1])
        await userEvent.tab()
        await userEvent.tab()
        expect(document.activeElement).toBe(buttons[0])
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(opener)
        expect(activateBackground).not.toHaveBeenCalled()
    })

    it.each(['dialog', 'menu'] as const)('允许操作高亮目标打开的 %s，关闭后恢复目标焦点', async kind => {
        const open = ref(false)
        const confirm = vi.fn()
        const steps = [{ title: '浮层入口', target: '#tour-overlay-trigger' }]
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { id: 'tour-overlay-start', onClick: () => { open.value = true } }, '打开导览'),
                kind === 'dialog'
                    ? h(DialogRoot, {}, () => [
                        h(DialogTrigger, { id: 'tour-overlay-trigger' }, () => '打开对话框'),
                        h(DialogContent, {}, () => [
                            h(DialogTitle, {}, () => '编辑'),
                            h(DialogDescription, {}, () => '输入名称'),
                            h('input', { id: 'tour-dialog-input' }),
                            h('button', { id: 'tour-child-confirm', onClick: confirm }, '保存'),
                        ]),
                    ])
                    : h('div', { id: 'tour-overlay-trigger' }, [
                        h(DropdownMenuRoot, {}, () => [
                            h(DropdownMenuTrigger, {}, () => '打开菜单'),
                            h(DropdownMenuContent, {}, () => h(DropdownMenuItem, { id: 'tour-child-confirm', onSelect: confirm }, () => '选择')),
                        ]),
                    ]),
                h(Tour, { open: open.value, steps, 'onUpdate:open': value => { open.value = value } }),
                h('button', { id: 'tour-other-action' }, '背景操作'),
            ]),
        }))
        await userEvent.click(document.getElementById('tour-overlay-start')!)
        const target = document.getElementById('tour-overlay-trigger')!
        const trigger = kind === 'dialog' ? target : target.querySelector('button')!
        await expect.poll(() => document.querySelector<HTMLElement>('.brutx-tour [role=dialog]')?.inert).toBe(false)
        await userEvent.click(trigger)
        const action = document.getElementById('tour-child-confirm')!
        expect(action).toBeTruthy()
        expect(action.closest('[inert]')).toBeNull()
        expect(document.getElementById('tour-other-action')?.closest('[inert]')).not.toBeNull()
        if (kind === 'dialog') {
            const input = document.getElementById('tour-dialog-input') as HTMLInputElement
            await userEvent.fill(input, '可输入')
            expect(input.value).toBe('可输入')
        } else {
            await expect.poll(() => action.closest('[role=menu]')?.contains(document.activeElement)).toBe(true)
            await userEvent.keyboard('{ArrowDown}')
            expect(document.activeElement).toBe(action)
        }
        await userEvent.click(action)
        expect(confirm).toHaveBeenCalledOnce()
        if (kind === 'dialog') await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(trigger)
        expect(open.value).toBe(true)
        document.getElementById('tour-other-action')?.focus()
        expect(document.activeElement).toBe(trigger)
    })

    it('按实际调用控件接通高亮按钮打开的命令式对话框', async () => {
        const open = ref(false)
        let dialog: DialogInstance | undefined
        const steps = [{ title: '命令式浮层', target: '#tour-imperative-dialog' }]
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { id: 'tour-imperative-start', onClick: () => { open.value = true } }, '打开导览'),
                h('button', {
                    id: 'tour-imperative-dialog',
                    onClick: () => {
                        dialog = showDialog({
                            title: '编辑资料',
                            description: '输入并关闭',
                            content: () => h('input', { id: 'tour-imperative-input' }),
                            transitionDuration: 0,
                        })
                    },
                }, '打开编辑器'),
                h(Tour, { open: open.value, steps, 'onUpdate:open': value => { open.value = value } }),
            ]),
        }))
        await userEvent.click(document.getElementById('tour-imperative-start')!)
        const anchor = document.getElementById('tour-imperative-dialog')!
        try {
            await userEvent.click(anchor)
            await expect.poll(() => document.activeElement?.id).toBe('tour-imperative-input')
            const input = document.getElementById('tour-imperative-input') as HTMLInputElement
            await userEvent.fill(input, '资料')
            expect(input.value).toBe('资料')
            await userEvent.keyboard('{Escape}')
            await expect.poll(() => document.activeElement).toBe(anchor)
            expect(open.value).toBe(true)
        } finally {
            dialog?.destroy()
        }
    })

    it('在对话框内按 Escape 只关闭上层导览', async () => {
        const openDialog = ref(false)
        const openTour = ref(false)
        const steps = [{ title: '内层导览', target: '#inside-tour-target' }]
        mounted = mount(defineComponent({
            setup: () => () => h(DialogRoot, {
                open: openDialog.value, 'onUpdate:open': value => { openDialog.value = value },
            }, () => [
                h(DialogTrigger, { id: 'tour-dialog-opener' }, () => '打开对话框'),
                h(DialogContent, {}, () => [
                    h(DialogTitle, {}, () => '外层对话框'),
                    h(DialogDescription, {}, () => '说明'),
                    h('button', { id: 'dialog-tour-start', onClick: () => { openTour.value = true } }, '打开导览'),
                    h('button', { id: 'inside-tour-target' }, '高亮目标'),
                    h(Tour, { open: openTour.value, steps, 'onUpdate:open': value => { openTour.value = value } }),
                ]),
            ]),
        }))
        await userEvent.click(document.getElementById('tour-dialog-opener')!)
        const opener = document.getElementById('dialog-tour-start')!
        await userEvent.click(opener)
        await expect.poll(() => document.querySelector('.brutx-tour')?.contains(document.activeElement)).toBe(true)
        await userEvent.keyboard('{Escape}')
        expect(openTour.value).toBe(false)
        expect(openDialog.value).toBe(true)
        expect(document.activeElement).toBe(opener)
        await userEvent.keyboard('{Escape}')
        expect(openDialog.value).toBe(false)
    })

    it('从无遮罩步骤切换有遮罩后还原最初的打开按钮', async () => {
        const open = ref(false)
        const steps = [
            { title: '普通步骤', target: '#mixed-tour-target', mask: false },
            { title: '遮罩步骤', target: '#mixed-tour-target', mask: true },
        ]
        mounted = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { id: 'mixed-tour-opener', onClick: () => { open.value = true } }, '打开导览'),
                h('button', { id: 'mixed-tour-target' }, '高亮目标'),
                h(Tour, { steps, open: open.value, 'onUpdate:open': value => { open.value = value } }),
            ]),
        }))
        const opener = document.getElementById('mixed-tour-opener')!
        await userEvent.click(opener)
        await expect.poll(() => document.querySelector('.brutx-tour')?.contains(document.activeElement)).toBe(true)
        await userEvent.tab()
        await userEvent.keyboard('{Enter}')
        await expect.poll(() => document.querySelector('.brutx-tour [aria-label="遮罩步骤"]')).not.toBeNull()
        await userEvent.keyboard('{Escape}')
        expect(open.value).toBe(false)
        await expect.poll(() => document.activeElement).toBe(opener)
    })

    it('在两层容器滚动后同步更新面板位置和遮罩镂空', async () => {
        const tour = mountTour()
        const target = tour.element('#tour-first')
        const panel = () => tour.element('[role="dialog"]')
        const canvas = () => tour.element<HTMLCanvasElement>('canvas')
        const expectedTop = () => Math.round(target.getBoundingClientRect().bottom + POPOVER_GAP_PX)
        const alphaAt = (x: number, y: number) => canvas().getContext('2d')!
            .getImageData(Math.round(x * window.devicePixelRatio), Math.round(y * window.devicePixelRatio), 1, 1).data[3]

        tour.open.value = true
        await expect.poll(() => panel()?.getBoundingClientRect().top === expectedTop()).toBe(true)
        const before = target.getBoundingClientRect()
        const scrollY = window.scrollY
        const x = before.left + before.width / 2
        const previousHoleY = before.bottom - HOLE_EDGE_INSET
        expect(alphaAt(x, previousHoleY)).toBe(0)

        for (const container of ['#tour-inner', '#tour-outer']) {
            const oldTop = target.getBoundingClientRect().top
            tour.element(container).scrollTop += SCROLL_DELTA
            expect(target.getBoundingClientRect().top).toBe(oldTop - SCROLL_DELTA)
            await expect.poll(() => panel().getBoundingClientRect().top).toBe(expectedTop())
            const rect = target.getBoundingClientRect()
            expect(alphaAt(x, rect.top + rect.height / 2)).toBe(0)
            expect(alphaAt(x, previousHoleY)).toBeGreaterThan(0)
        }
        expect(window.scrollY).toBe(scrollY)
    })

    it('快速切步、关闭、重开和卸载时清理各步的观察及待执行定位', async () => {
        const activeTargets = new Map<ResizeObserver, Set<Element>>()
        const observe = ResizeObserver.prototype.observe
        const disconnect = ResizeObserver.prototype.disconnect
        vi.spyOn(ResizeObserver.prototype, 'observe').mockImplementation(function (this: ResizeObserver, target, options) {
            const targets = activeTargets.get(this) ?? new Set()
            targets.add(target)
            activeTargets.set(this, targets)
            observe.call(this, target, options)
        })
        vi.spyOn(ResizeObserver.prototype, 'disconnect').mockImplementation(function (this: ResizeObserver) {
            activeTargets.delete(this)
            disconnect.call(this)
        })

        const tour = mountTour()
        const trigger = tour.element('#tour-trigger')
        const first = tour.element('#tour-first')
        const second = tour.element('#tour-second')
        const trackedTargets = () => [...activeTargets.values()].flatMap(targets => [...targets])
        const firstRect = vi.spyOn(first, 'getBoundingClientRect')
        const secondRect = vi.spyOn(second, 'getBoundingClientRect')
        const skipButton = () => tour.element('[role="dialog"] button')

        // 定位启动后立刻关闭，以覆盖旧步骤跨 nextTick 的清理。
        const firstScroll = vi.spyOn(first, 'scrollIntoView').mockImplementationOnce(() => { tour.open.value = false })
        trigger.focus()
        tour.open.value = true
        await expect.poll(() => firstScroll.mock.calls.length).toBe(1)
        await nextFrame()
        await nextFrame()
        expect(trackedTargets()).toEqual([])
        expect(document.activeElement).toBe(trigger)

        tour.open.value = true
        await expect.poll(() => document.activeElement === skipButton()).toBe(true)
        const inner = tour.element('#tour-inner')
        inner.dispatchEvent(new Event('scroll'))
        inner.dispatchEvent(new Event('scroll'))
        tour.current.value = 1
        await nextTick()
        firstRect.mockClear()

        await expect.poll(() => trackedTargets().includes(second)).toBe(true)
        expect(trackedTargets()).not.toContain(first)
        await nextFrame()
        expect(firstRect).not.toHaveBeenCalled()
        expect(tour.element('[role="dialog"]').getAttribute('aria-label')).toBe('Second step')
        expect(document.activeElement).toBe(skipButton())

        inner.dispatchEvent(new Event('scroll'))
        inner.dispatchEvent(new Event('scroll'))
        tour.open.value = false
        await nextTick()
        expect(document.activeElement).toBe(trigger)
        tour.current.value = 0
        tour.open.value = true
        await expect.poll(() => document.activeElement === skipButton()).toBe(true)
        expect(trackedTargets()).toContain(first)
        expect(trackedTargets()).not.toContain(second)

        inner.dispatchEvent(new Event('scroll'))
        inner.dispatchEvent(new Event('scroll'))
        tour.showTour.value = false
        await nextTick()
        firstRect.mockClear()
        secondRect.mockClear()
        await nextFrame()
        expect(trackedTargets()).toEqual([])
        expect(firstRect).not.toHaveBeenCalled()
        expect(secondRect).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(trigger)
        await userEvent.keyboard('{Escape}')
        expect(tour.onSkip).not.toHaveBeenCalled()
    })
})
