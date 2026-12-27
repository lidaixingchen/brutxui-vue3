import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { Info } from '@lucide/vue'
import { mount } from '@/test/browser-mount'
import { renderToStringChecked, withSsrDiagnostics } from '@/test/ssr-render'
import Button from '../button/Button.vue'
import Alert from './Alert.vue'
import AlertTitle from './AlertTitle.vue'
import AlertDescription from './AlertDescription.vue'
import '../../../dist/styles.css'

const WIDTHS = [320, 390]
const HEIGHT_PX = 844
const PAGE_PADDING_PX = 16
const TOLERANCE_PX = 1
const CASES = [
    {
        title: 'DeploymentValidationRequiresAdditionalReviewAndApproval',
        description: 'A'.repeat(300),
        withIcon: false,
        asChild: false,
    },
    {
        title: '部署验证与审批结果'.repeat(8),
        description: '请检查本次提交的配置并确认后续处理方式。'.repeat(12),
        withIcon: false,
        asChild: true,
    },
    {
        title: 'The deployment needs your approval',
        description: `Read the deployment details at https://example.test/${'validation'.repeat(30)}`,
        withIcon: true,
        asChild: false,
    },
]

let wrapper: ReturnType<typeof mount> | undefined
let originalViewport: { width: number; height: number } | undefined

afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    if (originalViewport) await page.viewport(originalViewport.width, originalViewport.height)
    originalViewport = undefined
})

it('窄栏内的多个操作分行排列且保留点击空间', () => {
    const columnWidth = '14rem'
    const actions = ['View details', 'Remind me later']
    wrapper = mount(defineComponent(() => () => h('div', { style: { width: columnWidth } }, [
        h(Alert, { variant: 'warning' }, {
            default: () => h(AlertTitle, null, () => 'Low storage'),
            actions: () => actions.map(label => h(Button, { size: 'sm' }, () => label)),
        }),
    ])))
    const alert = wrapper.element.querySelector<HTMLElement>('[role="alert"]')!
    const buttons = alert.querySelectorAll('button')
    expect(buttons).toHaveLength(actions.length)
    expect(buttons[1].getBoundingClientRect().top).toBeGreaterThanOrEqual(buttons[0].getBoundingClientRect().bottom)
    expect(alert.scrollWidth).toBeLessThanOrEqual(alert.clientWidth + TOLERANCE_PX)
})

it('随描述 ID 更新和卸载同步关联并保留其他描述', async () => {
    const id = ref<string | undefined>()
    const showFirst = ref(true)
    const showSecond = ref(true)
    const secondId = 'detail-secondary'
    wrapper = mount(defineComponent({
        setup: () => () => h(Alert, null, () => [
            showFirst.value && h(AlertDescription, { id: id.value }, () => '同步失败'),
            showSecond.value && h(AlertDescription, { id: secondId }, () => '请稍后重试'),
        ]),
    }))

    const alert = wrapper.element
    await nextTick()
    const generatedId = alert.firstElementChild!.id
    expect(alert.getAttribute('aria-describedby')).toBe(`${generatedId} ${secondId}`)
    expect(computeAccessibleDescription(alert)).toBe('同步失败 请稍后重试')

    id.value = 'detail-primary'
    await nextTick()
    expect(alert.getAttribute('aria-describedby')).toBe(`${id.value} ${secondId}`)
    expect(computeAccessibleDescription(alert)).toBe('同步失败 请稍后重试')

    id.value = undefined
    await nextTick()
    expect(alert.getAttribute('aria-describedby')).toBe(`${generatedId} ${secondId}`)

    id.value = 'detail-retry'
    await nextTick()
    showFirst.value = false
    await nextTick()
    expect(alert.getAttribute('aria-describedby')).toBe(secondId)
    expect(computeAccessibleDescription(alert)).toBe('请稍后重试')

    showSecond.value = false
    await nextTick()
    expect(alert.hasAttribute('aria-describedby')).toBe(false)
})

it('在水合后使用服务端生成的描述 ID 建立关联', async () => {
    const Root = defineComponent({
        setup: () => () => h(Alert, null, () => h(AlertDescription, null, () => '请稍后重试')),
    })
    const host = document.createElement('div')
    host.innerHTML = await renderToStringChecked(createSSRApp(Root))
    document.body.appendChild(host)
    const app = createSSRApp(Root)
    try {
        const alert = host.firstElementChild!
        const descriptionId = alert.firstElementChild!.id
        expect(descriptionId).toBeTruthy()
        expect(alert.hasAttribute('aria-describedby')).toBe(false)

        await withSsrDiagnostics([app], async () => {
            app.mount(host)
            await nextTick()
        })

        expect(host.firstElementChild).toBe(alert)
        expect(alert.getAttribute('aria-describedby')).toBe(descriptionId)
        expect(computeAccessibleDescription(alert)).toBe('请稍后重试')
    } finally {
        app.unmount()
        host.remove()
    }
})

function textLines(element: HTMLElement) {
    const range = document.createRange()
    range.selectNodeContents(element)
    return [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0)
}

describe.each(WIDTHS)('Alert 在 %spx 下的长文本布局', (width) => {
    it.each(CASES)('完整呈现 $title 并保留关闭操作', async ({ title, description, withIcon, asChild }) => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(width, HEIGHT_PX)
        let closeCount = 0
        wrapper = mount(defineComponent({
            setup: () => () => h('main', {
                style: { width: '100%', boxSizing: 'border-box', padding: `${PAGE_PADDING_PX}px` },
            }, [h(Alert, { closable: true, onClose: () => closeCount++ }, () => [
                ...(withIcon ? [h(Info, { 'data-testid': 'alert-icon', 'aria-hidden': 'true' })] : []),
                h(AlertTitle, { asChild, 'data-testid': 'alert-title' }, () => asChild ? h('h2', {}, title) : title),
                h(AlertDescription, { 'data-testid': 'alert-description' }, () => description),
            ])]),
        }))
        await nextTick()

        const root = wrapper.element.querySelector<HTMLElement>('[role="alert"]')!
        const heading = root.querySelector<HTMLElement>('[data-testid="alert-title"]')!
        const summary = root.querySelector<HTMLElement>('[data-testid="alert-description"]')!
        const close = root.querySelector<HTMLButtonElement>('button')!
        const closeBounds = close.getBoundingClientRect()
        const crossBounds = close.querySelector('svg')!.getBoundingClientRect()

        expect(heading.textContent).toBe(title)
        expect(heading.tagName).toBe(asChild ? 'H2' : 'H5')
        expect(summary.textContent).toBe(description)
        expect(root.getAttribute('aria-describedby')).toBe(summary.id)
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)

        for (const text of [heading, summary]) {
            const bounds = text.getBoundingClientRect()
            const lines = textLines(text)
            expect(lines.length).toBeGreaterThan(1)
            expect(lines.every(line => line.right <= bounds.right + TOLERANCE_PX)).toBe(true)
            expect(lines.every(line => line.right <= closeBounds.left + TOLERANCE_PX)).toBe(true)
            if (withIcon) {
                const icon = root.querySelector('[data-testid="alert-icon"]')!.getBoundingClientRect()
                expect(lines.every(line => line.left >= icon.right - TOLERANCE_PX)).toBe(true)
            }
        }

        expect(crossBounds.width).toBeGreaterThan(0)
        expect(crossBounds.left).toBeGreaterThanOrEqual(closeBounds.left - TOLERANCE_PX)
        expect(crossBounds.right).toBeLessThanOrEqual(closeBounds.right + TOLERANCE_PX)
        const hitTarget = document.elementFromPoint(
            closeBounds.left + closeBounds.width / 2,
            closeBounds.top + closeBounds.height / 2,
        )
        expect(hitTarget !== null && close.contains(hitTarget)).toBe(true)

        if (asChild) {
            close.focus()
            await userEvent.keyboard('{Enter}')
        } else {
            await userEvent.click(close)
        }
        expect(closeCount).toBe(1)
    })
})
