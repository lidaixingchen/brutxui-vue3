import { afterEach, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@/test/browser-mount'
import Checkbox from '@/components/checkbox/Checkbox.vue'
import RadioGroup from '@/components/radio-group/RadioGroup.vue'
import RadioGroupItem from '@/components/radio-group/RadioGroupItem.vue'
import '../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => wrapper?.unmount())

it.each(['ltr', 'rtl'])('%s 相邻小号选择框的四角与默认尺寸具有相同的点击范围', dir => {
    const sizes = ['sm', 'sm', 'default'] as const
    wrapper = mount({
        render: () => h('div', { dir, class: 'p-4' }, [
            h('div', { class: 'flex' }, sizes.map(size => h(Checkbox, { size }))),
            h(RadioGroup, { class: 'gap-0' }, () => sizes.map((size, index) => (
                h(RadioGroupItem, { size, value: String(index) })
            ))),
        ]),
    })

    for (const role of ['checkbox', 'radio']) {
        const controls = Array.from(wrapper.element.querySelectorAll<HTMLElement>(`[role="${role}"]`))
        const standard = controls.pop()!.getBoundingClientRect()
        const halfPixel = 0.5
        const radius = standard.width / 2 - halfPixel
        for (const control of controls) {
            const box = control.getBoundingClientRect()
            expect(box.width).toBeLessThan(standard.width)
            for (const x of [-radius, radius]) {
                for (const y of [-radius, radius]) {
                    const hit = document.elementFromPoint(box.left + box.width / 2 + x, box.top + box.height / 2 + y)
                    expect(hit?.closest('[role]')).toBe(control)
                }
            }
        }
    }
})
