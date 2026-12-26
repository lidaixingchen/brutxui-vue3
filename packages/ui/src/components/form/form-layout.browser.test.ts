import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, provide, ref, type PropType } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Form from './Form.vue'
import FormControl from './FormControl.vue'
import FormItem from './FormItem.vue'
import FormLabel from './FormLabel.vue'
import FormMessage from './FormMessage.vue'
import FormWizard from './FormWizard.vue'
import { formFieldKey } from './form-context'
import Input from '../input/Input.vue'
import { provideLocale } from '@/composables/useLocale'
import { en, zhCN } from '@/locales'

const FORM_WIDTH = 304
const MOBILE_VIEWPORT_WIDTH = 390
const DESKTOP_VIEWPORT_WIDTH = 1440
const VIEWPORT_HEIGHT = 844
const MINIMUM_CONTROL_WIDTH = 128
const LONG_LABEL = '企业账户安全联系人电子邮件地址（用于订单更新与安全通知）'
const SHORT_LABEL = '邮箱'
const LONG_ERROR = '请输入有效邮箱地址，并确认该地址与企业账户的注册信息一致；此邮箱还会用于接收订单、安全和发票通知。'
const FIELD_IDENTIFIER = 'NEXT_PUBLIC_BILLING_REGION'
const HORIZONTAL_LAYOUT_CASES = [
    { labelPosition: 'left' as const, viewportWidth: MOBILE_VIEWPORT_WIDTH },
    { labelPosition: 'right' as const, viewportWidth: MOBILE_VIEWPORT_WIDTH },
    { labelPosition: 'left' as const, viewportWidth: DESKTOP_VIEWPORT_WIDTH },
    { labelPosition: 'right' as const, viewportWidth: DESKTOP_VIEWPORT_WIDTH },
]

let host: HTMLDivElement | null = null
let wrapper: ReturnType<typeof mount> | null = null
let originalViewport: { width: number; height: number } | null = null

const LayoutFieldContext = defineComponent({
    props: {
        error: { type: String, required: true },
    },
    setup(props, { slots }) {
        provide(formFieldKey, {
            name: ref('contact-email'),
            error: ref(props.error),
            value: ref(''),
            setValue: () => {},
            setError: () => {},
        })

        return () => slots.default?.()
    },
})

const FormLayoutFixture = defineComponent({
    props: {
        labelPosition: { type: String as PropType<'left' | 'right' | 'top'>, required: true },
        label: { type: String, required: true },
        error: { type: String, required: true },
    },
    setup(props) {
        return () => h(Form, { labelPosition: props.labelPosition }, {
            default: () => h(LayoutFieldContext, { error: props.error }, {
                default: () => h(FormItem, {}, {
                    default: () => [
                        h(FormLabel, {}, { default: () => props.label }),
                        h(FormControl, {}, {
                            default: () => h(Input, { 'aria-label': '企业账户安全联系人邮箱' }),
                        }),
                        h(FormMessage),
                    ],
                }),
            }),
        })
    },
})

async function mountFormFixture(options: {
    labelPosition: 'left' | 'right' | 'top'
    label: string
    error?: string
}, viewportWidth = DESKTOP_VIEWPORT_WIDTH) {
    originalViewport = { width: window.innerWidth, height: window.innerHeight }
    await page.viewport(viewportWidth, VIEWPORT_HEIGHT)
    host = document.createElement('div')
    Object.assign(host.style, {
        width: `${FORM_WIDTH}px`,
    })
    document.body.appendChild(host)
    wrapper = mount(FormLayoutFixture, {
        props: {
            ...options,
            error: options.error ?? '',
        },
        attachTo: host,
    })
    await nextTick()
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    return host
}

function lineHeight(element: Element) {
    return Number.parseFloat(getComputedStyle(element).lineHeight)
}

afterEach(async () => {
    wrapper?.unmount()
    wrapper = null
    host?.remove()
    host = null
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = null
    }
})

describe('Form horizontal label layout', () => {
    it.each(HORIZONTAL_LAYOUT_CASES)(
        'wraps long $labelPosition labels in a narrow form at a $viewportWidthpx viewport',
        async ({ labelPosition, viewportWidth }) => {
            const container = await mountFormFixture({ labelPosition, label: LONG_LABEL }, viewportWidth)
            const item = container.querySelector('form > div')!
            const label = container.querySelector('label')!
            const input = container.querySelector('input')!
            const labelRect = label.getBoundingClientRect()
            const inputRect = input.getBoundingClientRect()
            const itemRect = item.getBoundingClientRect()

            expect(labelRect.height).toBeGreaterThan(lineHeight(label))
            expect(inputRect.width).toBeGreaterThanOrEqual(MINIMUM_CONTROL_WIDTH)
            expect(inputRect.left).toBeGreaterThanOrEqual(labelRect.right)
            expect(inputRect.right).toBeLessThanOrEqual(itemRect.right)
            expect(item.scrollWidth).toBe(item.clientWidth)
        },
    )

    it('keeps a short horizontal label compact and gives the remaining row to the input', async () => {
        const container = await mountFormFixture(
            { labelPosition: 'right', label: SHORT_LABEL },
            DESKTOP_VIEWPORT_WIDTH,
        )
        const label = container.querySelector('label')!
        const input = container.querySelector('input')!

        expect(label.getBoundingClientRect().height).toBeLessThanOrEqual(lineHeight(label))
        expect(input.getBoundingClientRect().width).toBeGreaterThan(FORM_WIDTH / 2)
    })

    it('wraps a right-aligned field identifier inside its label column', async () => {
        const container = await mountFormFixture({
            labelPosition: 'right',
            label: FIELD_IDENTIFIER,
        }, MOBILE_VIEWPORT_WIDTH)
        const label = container.querySelector('label')!
        const input = container.querySelector('input')!
        const range = document.createRange()
        range.selectNodeContents(label)
        const lines = Array.from(range.getClientRects())
        expect(lines.length).toBeGreaterThan(1)
        for (const line of lines) {
            expect(line.left).toBeGreaterThanOrEqual(container.getBoundingClientRect().left)
            expect(line.right).toBeLessThanOrEqual(input.getBoundingClientRect().left)
        }
    })

    it('keeps long error text inside the horizontal control column', async () => {
        const container = await mountFormFixture({
            labelPosition: 'right',
            label: LONG_LABEL,
            error: LONG_ERROR,
        }, DESKTOP_VIEWPORT_WIDTH)
        const item = container.querySelector('form > div')!
        const label = container.querySelector('label')!
        const message = container.querySelector('[role="alert"]')!
        const itemRect = item.getBoundingClientRect()
        const labelRect = label.getBoundingClientRect()
        const messageRect = message.getBoundingClientRect()

        expect(messageRect.left).toBeGreaterThanOrEqual(labelRect.right)
        expect(messageRect.right).toBeLessThanOrEqual(itemRect.right)
        expect(message.scrollWidth).toBe(message.clientWidth)
        expect(item.scrollWidth).toBe(item.clientWidth)
    })

    it('stacks a long top label above the input', async () => {
        const container = await mountFormFixture(
            { labelPosition: 'top', label: LONG_LABEL },
            DESKTOP_VIEWPORT_WIDTH,
        )
        const label = container.querySelector('label')!
        const input = container.querySelector('input')!

        expect(label.getBoundingClientRect().height).toBeGreaterThan(lineHeight(label))
        expect(input.getBoundingClientRect().top).toBeGreaterThanOrEqual(label.getBoundingClientRect().bottom)
    })
})

describe('表单向导底栏', () => {
    const wizardSteps = [
        { id: 'contact', title: '企业账户安全联系人联系方式' },
        { id: 'settings', title: '账户设置' },
        { id: 'confirm', title: '确认和提交' },
    ]
    const WIZARD_VIEWPORT_WIDTH = 320
    const WIZARD_CONTENT_WIDTH = 288
    const longLabels = {
        ...en,
        formWizard: {
            ...en.formWizard,
            nextStep: 'Continue to the next account verification step',
        },
    }

    function lineCount(element: Element) {
        const range = document.createRange()
        range.selectNodeContents(element)
        return range.getClientRects().length
    }

    async function mountWizard(locale: typeof zhCN, steps = wizardSteps, viewportWidth = WIZARD_VIEWPORT_WIDTH) {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(viewportWidth, VIEWPORT_HEIGHT)
        host = document.createElement('div')
        host.style.width = `${WIZARD_CONTENT_WIDTH}px`
        document.body.appendChild(host)
        wrapper = mount(defineComponent(() => {
            provideLocale(locale)
            return () => h(FormWizard, { steps })
        }), { attachTo: host })
    }

    it('在步骤内容旁展示并播报校验错误，长字段值和错误均在向导内换行', async () => {
        const identifier = [FIELD_IDENTIFIER, FIELD_IDENTIFIER].join('_')
        const email = ref('')
        host = document.createElement('div')
        host.style.width = `${WIZARD_CONTENT_WIDTH}px`
        document.body.appendChild(host)
        const steps = [
            { ...wizardSteps[0], validator: () => ({ valid: !!email.value, errors: { email: identifier } }) },
            wizardSteps[1],
        ]
        wrapper = mount({
            render: () => h(FormWizard, { steps, modelValue: { email: email.value } }, {
                'step-contact': () => h(Input, {
                    ariaLabel: SHORT_LABEL,
                    modelValue: email.value,
                    'onUpdate:modelValue': (value: string | number) => { email.value = String(value) },
                }),
                'step-settings': () => h('p', identifier),
            }),
        }, { attachTo: host })

        const next = page.getByRole('button', { name: zhCN.formWizard.nextStep })
        await userEvent.click(next)
        const alert = page.getByRole('alert')
        await expect.element(alert).toHaveTextContent(identifier)
        expect(alert.element().getBoundingClientRect().bottom).toBeLessThan(next.element().getBoundingClientRect().top)
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth)

        await page.getByRole('textbox', { name: SHORT_LABEL }).fill('contact@example.test')
        await expect.element(alert).not.toBeInTheDocument()
        await userEvent.click(next)
        await expect.element(page.getByText(identifier)).toBeVisible()
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth)
    })

    it.each([
        { locale: zhCN, steps: wizardSteps },
        { locale: en, steps: wizardSteps.slice(0, 2) },
    ])('在 320px 保持上一步、下一步与完成的短文案单行', async ({ locale, steps }) => {
        await mountWizard(locale, steps)
        const { nextStep, previousStep, complete } = locale.formWizard
        const getAction = (name: string) => page.getByRole('button', { name, exact: true })
        const next = getAction(nextStep)
        expect(lineCount(next.element())).toBe(1)
        for (let index = 1; index < steps.length; index++) {
            await userEvent.click(next)
            const previous = getAction(previousStep).element()
            const action = (index === steps.length - 1 ? getAction(complete) : next).element()
            expect(lineCount(previous)).toBe(1)
            expect(lineCount(action)).toBe(1)
            const counter = page.getByText(locale.formWizard.stepOf
                .replace('{current}', String(index + 1)).replace('{total}', String(steps.length))).element()
            expect(counter.getBoundingClientRect().bottom).toBeLessThan(previous.getBoundingClientRect().top)
        }
        await userEvent.click(getAction(previousStep))
        await expect.element(next).toBeVisible()
    })

    it('允许长动作文案换行并增高按钮', async () => {
        await mountWizard(longLabels, wizardSteps.slice(0, 2))
        const action = page.getByRole('button', { name: longLabels.formWizard.nextStep, exact: true }).element()
        const width = action.getBoundingClientRect().width
        const height = action.getBoundingClientRect().height
        expect(width).toBeLessThan(WIZARD_CONTENT_WIDTH)
        expect(lineCount(action)).toBeGreaterThan(1)
        expect(height).toBeGreaterThan(lineHeight(action) * lineCount(action))
    })

    it('桌面下按向导容器宽度切换计数位置', async () => {
        await mountWizard(en, wizardSteps.slice(0, 2), DESKTOP_VIEWPORT_WIDTH)
        const action = page.getByRole('button', { name: en.formWizard.nextStep, exact: true }).element()
        const counter = page.getByText('Step 1 of 2').element()
        const separated = () => counter.getBoundingClientRect().bottom < action.getBoundingClientRect().top
        expect(separated()).toBe(true)

        const WIDE_WIZARD_WIDTH = 680
        host!.style.width = `${WIDE_WIZARD_WIDTH}px`
        await expect.poll(separated).toBe(false)
        const actionBounds = action.getBoundingClientRect()
        const counterBounds = counter.getBoundingClientRect()
        expect(counterBounds.right).toBeLessThan(actionBounds.left)
        expect(counterBounds.top).toBeGreaterThan(actionBounds.top)

        host!.style.width = `${WIZARD_CONTENT_WIDTH}px`
        await expect.poll(separated).toBe(true)
    })

    it.each([
        { hostStyle: { display: 'inline-block' }, withContent: true },
        { hostStyle: { width: 'fit-content' }, withContent: false },
    ])('由内容确定宿主宽度时保留向导和操作按钮的布局（插槽内容 $withContent）', async ({ hostStyle, withContent }) => {
        originalViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(DESKTOP_VIEWPORT_WIDTH, VIEWPORT_HEIGHT)
        host = document.createElement('div')
        Object.assign(host.style, hostStyle)
        document.body.appendChild(host)

        const contentWidth = 420
        const steps = wizardSteps.slice(0, 2)
        wrapper = mount(defineComponent(() => {
            provideLocale(en)
            return () => h(FormWizard, { steps, showIndicator: false }, withContent
                ? { 'step-contact': () => h('div', { style: { width: `${contentWidth}px` } }, 'Verification details') }
                : {})
        }), { attachTo: host })

        const wizard = page.getByRole('form').element()
        const action = page.getByRole('button', { name: en.formWizard.nextStep, exact: true })
        const wizardBounds = wizard.getBoundingClientRect()
        if (withContent) {
            expect(wizardBounds.width).toBeGreaterThanOrEqual(contentWidth)
        }
        expect(lineCount(action.element())).toBe(1)
        expect(action.element().getBoundingClientRect().right).toBeLessThanOrEqual(wizardBounds.right)
        await userEvent.click(action)
        await expect.element(page.getByRole('button', { name: en.formWizard.complete, exact: true })).toBeVisible()
    })
})

describe('FormWizard navigation focus', () => {
    it.each([true, false])('enters the next step in keyboard order (indicator: %s)', async showIndicator => {
        wrapper = mount({
            render: () => h(FormWizard, {
                steps: [{ id: 'contact', title: '联系方式' }, { id: 'shipping', title: '配送信息' }],
                showIndicator,
            }, {
                'step-contact': () => h(Input, { ariaLabel: '姓名' }),
                'step-shipping': () => [
                    h(Input, { ariaLabel: '预置地址', readonly: true }),
                    h(Input, { ariaLabel: '快递公司' }),
                    h(Input, { ariaLabel: '快递单号' }),
                ],
            }),
        })

        const contact = page.getByRole('textbox', { name: '姓名' })
        const provider = page.getByRole('textbox', { name: '快递公司' })
        const tracking = page.getByRole('textbox', { name: '快递单号' })
        await contact.fill('张三')
        await userEvent.keyboard('{Tab}')
        await expect.element(page.getByRole('button', { name: '下一步' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        await expect.element(provider).toHaveFocus()
        await userEvent.keyboard('{Tab}')
        await expect.element(tracking).toHaveFocus()
        await page.getByRole('button', { name: '上一步' }).click()
        await expect.element(contact).toHaveFocus()
    })

    it.each(['outside', 'inside', 'unfocused'] as const)('replaces a step while focus is %s', async focus => {
        const steps = ref([
            { id: 'contact', title: '联系方式' },
            { id: 'review', title: '核对信息' },
        ])
        wrapper = mount({
            render: () => h('div', [
                h(Input, { ariaLabel: '向导外搜索' }),
                h(FormWizard, { steps: steps.value }, {
                    'step-contact': () => h(Input, { ariaLabel: '姓名' }),
                    'step-company': () => h(Input, { ariaLabel: '公司名称' }),
                }),
            ]),
        })

        const outside = page.getByRole('textbox', { name: '向导外搜索' })
        const inside = page.getByRole('textbox', { name: '姓名' })
        if (focus === 'outside') await outside.fill('订单')
        if (focus === 'inside') await inside.fill('张三')

        await Promise.resolve()
        steps.value = [{ id: 'company', title: '公司信息' }, steps.value[1]]
        await nextTick()

        const replacement = page.getByRole('textbox', { name: '公司名称' })
        await expect.element(replacement).toBeVisible()
        if (focus === 'inside') {
            expect(document.activeElement).toBe(replacement.element())
        } else if (focus === 'outside') {
            expect(document.activeElement).toBe(outside.element())
        } else {
            expect(document.activeElement).toBe(document.body)
        }
    })

    it('keeps keyboard focus within a step whose validation blocks navigation', async () => {
        wrapper = mount({
            render: () => h(FormWizard, {
                steps: [
                    { id: 'contact', title: '联系方式', validator: () => ({ valid: false, errors: { name: '请填写姓名' } }) },
                    { id: 'shipping', title: '配送信息' },
                ],
                showIndicator: false,
            }, {
                'step-contact': () => h(Input, { ariaLabel: '姓名' }),
                'step-shipping': () => h(Input, { ariaLabel: '快递公司' }),
            }),
        })
        const next = page.getByRole('button', { name: '下一步' })
        const nextButton = next.element() as HTMLElement
        nextButton.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(next).toBeDisabled()
        await expect.element(page.getByRole('textbox', { name: '姓名' })).toHaveFocus()
    })
})
