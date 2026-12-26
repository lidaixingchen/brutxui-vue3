import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import RadioGroup from './RadioGroup.vue'
import RadioGroupItem from './RadioGroupItem.vue'

let fixture: ReturnType<typeof mount>

afterEach(() => fixture?.unmount())

async function setup(orientation: 'horizontal' | 'vertical', cancel = false) {
    const selected = ref('月付')
    const update = vi.fn((value: string) => { selected.value = value })
    const select = vi.fn((event: Event) => {
        if (cancel) event.preventDefault()
    })
    fixture = mount({
        render: () => h('form', [
            h(RadioGroup, {
                name: 'billing',
                orientation,
                modelValue: selected.value,
                'onUpdate:modelValue': update,
            }, () => ['月付', '季付', '年付'].map(value =>
                h(RadioGroupItem, { value, disabled: value === '季付', onSelect: select })
            )),
        ]),
    })
    const form = fixture.element as HTMLFormElement
    const [first, , last] = form.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    await nextTick()
    first!.focus()
    await new Promise(resolve => setTimeout(resolve))
    return { form, first: first!, last: last!, update, select }
}

function send(target: HTMLElement, type: 'keydown' | 'keyup', key: string) {
    target.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }))
}

describe('单选组方向键', () => {
    it.each([
        ['vertical', 'ArrowDown'],
        ['horizontal', 'ArrowRight'],
    ] as const)('%s 快速松键时焦点、选中状态和表单值同步', async (orientation, key) => {
        const { form, first, last, update, select } = await setup(orientation)
        send(first, 'keydown', key)
        await nextTick()
        expect(document.activeElement).toBe(last)
        send(last, 'keyup', key)
        await nextTick()
        expect(last).toHaveAttribute('aria-checked', 'true')
        expect(new FormData(form).get('billing')).toBe('年付')
        expect(update).toHaveBeenCalledExactlyOnceWith('年付')
        expect(select).toHaveBeenCalledOnce()
    })

    it('按住方向键时尊重选项对选择事件的取消', async () => {
        const { first, last, update, select } = await setup('vertical', true)
        send(first, 'keydown', 'ArrowDown')
        await vi.waitFor(() => expect(select).toHaveBeenCalledOnce())
        send(last, 'keyup', 'ArrowDown')
        await nextTick()
        expect(update).not.toHaveBeenCalled()
        expect(select).toHaveBeenCalledOnce()
        expect(first).toHaveAttribute('aria-checked', 'true')
    })

    it('程序化移动焦点和单独松键保留选中项', async () => {
        const { last, update, select } = await setup('horizontal')
        last.focus()
        send(last, 'keyup', 'ArrowRight')
        await nextTick()
        expect(select).not.toHaveBeenCalled()
        expect(update).not.toHaveBeenCalled()
    })
})
