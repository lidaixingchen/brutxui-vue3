import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import Stepper from './Stepper.vue'

const outerSteps = [
    { id: 'first', title: '外层第一步' },
    { id: 'last', title: '外层最后一步' },
]
const innerSteps = [
    { id: 'first', title: '内层第一步' },
    { id: 'last', title: '内层最后一步' },
]

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

function mountNestedStepper(innerClickable: boolean) {
    const outerModel = ref(0)
    const innerModel = ref(0)
    const outerClick = vi.fn()
    const innerClick = vi.fn()
    const contentClick = vi.fn()

    wrapper = mount({
        setup() {
            const content = () => [
                h(Button, { onClick: contentClick }, () => '步骤内容按钮'),
                h(Stepper, {
                    steps: innerSteps,
                    modelValue: innerModel.value,
                    clickable: innerClickable,
                    'onUpdate:modelValue': (index: number) => { innerModel.value = index },
                    onStepClick: innerClick,
                }),
            ]

            return () => h(Stepper, {
                steps: outerSteps,
                modelValue: outerModel.value,
                orientation: 'vertical',
                'onUpdate:modelValue': (index: number) => { outerModel.value = index },
                onStepClick: outerClick,
            }, { 'step-first': content, 'step-last': content })
        },
    })

    return {
        outerModel, innerModel, outerClick, innerClick, contentClick,
        outerFirst: page.getByRole('button', { name: /外层第一步/ }),
        outerLast: page.getByRole('button', { name: /外层最后一步/ }),
        innerFirst: page.getByRole('button', { name: /内层第一步/ }),
        innerLast: page.getByRole('button', { name: /内层最后一步/ }),
        contentButton: page.getByRole('button', { name: '步骤内容按钮' }),
    }
}

describe('Stepper 实例内的键盘导航', () => {
    it('水平箭头跟随实际布局方向，并与嵌套的纵向步骤条独立', async () => {
        const { innerFirst, innerLast, outerFirst, outerLast } = mountNestedStepper(true)
        wrapper!.element.setAttribute('dir', 'rtl')
        await userEvent.keyboard('{Tab}{Tab}{Tab}')
        await expect.element(innerFirst).toHaveFocus()
        await userEvent.keyboard('{ArrowLeft}')
        await expect.element(innerLast).toHaveFocus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(innerFirst).toHaveFocus()
        innerFirst.element().closest('[data-stepper-root]')!.setAttribute('dir', 'ltr')
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(innerLast).toHaveFocus()
        const first = outerFirst.element() as HTMLElement
        first.focus()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(outerLast).toHaveFocus()
    })

    it.each([{ innerClickable: true }, { innerClickable: false }])('外层按键只聚焦和激活外层步骤（内层 clickable=$innerClickable）', async ({ innerClickable }) => {
        const { outerModel, innerModel, outerClick, innerClick, outerFirst, outerLast, innerFirst } = mountNestedStepper(innerClickable)

        if (!innerClickable) await expect.element(innerFirst).toBeDisabled()

        await userEvent.keyboard('{Tab}')
        await expect.element(outerFirst).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(outerLast).toHaveFocus()
        expect(outerModel.value).toBe(0)

        await userEvent.keyboard('{Enter}')
        expect(outerModel.value).toBe(1)
        expect(outerClick).toHaveBeenCalledExactlyOnceWith(1)
        expect(innerModel.value).toBe(0)
        expect(innerClick).not.toHaveBeenCalled()

        await userEvent.keyboard('{Home}')
        await expect.element(outerFirst).toHaveFocus()
        await userEvent.keyboard('{End}')
        await expect.element(outerLast).toHaveFocus()
    })

    it('横向内层按自己的方向导航，插槽按钮保留独立操作', async () => {
        const { outerModel, innerModel, outerClick, innerClick, contentClick, innerFirst, innerLast, contentButton } = mountNestedStepper(true)

        await userEvent.keyboard('{Tab}{Tab}')
        await expect.element(contentButton).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}{End}{Enter}')
        await expect.element(contentButton).toHaveFocus()
        expect(contentClick).toHaveBeenCalledTimes(1)

        await userEvent.keyboard('{Tab}')
        await expect.element(innerFirst).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(innerFirst).toHaveFocus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(innerLast).toHaveFocus()
        await userEvent.keyboard('{Home}')
        await expect.element(innerFirst).toHaveFocus()
        await userEvent.keyboard('{End}')
        await expect.element(innerLast).toHaveFocus()
        expect(innerModel.value).toBe(0)

        await userEvent.keyboard('{Enter}')
        expect(innerModel.value).toBe(1)
        expect(innerClick).toHaveBeenCalledExactlyOnceWith(1)
        expect(outerModel.value).toBe(0)
        expect(outerClick).not.toHaveBeenCalled()
    })
})
