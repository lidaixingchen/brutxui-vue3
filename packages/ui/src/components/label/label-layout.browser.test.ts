import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import Checkbox from '../checkbox/Checkbox.vue'
import Label from './Label.vue'

const FIELD_TITLE = 'BILLING_ORGANIZATION_CONTACT_ACCOUNT_ID'
const ROW_WIDTH = '16rem'
let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => wrapper?.unmount())

describe('标签换行', () => {
    it.each(['ltr', 'rtl'])('在 %s 的窄行内换行并保留复选框点击关联', async (dir) => {
        const id = 'billing-contact'
        const labelId = `${id}-label`
        wrapper = mount({
            render: () => h('div', {
                dir,
                style: { display: 'flex', gap: '1rem', width: ROW_WIDTH },
            }, [
                h(Checkbox, { id }),
                h(Label, { id: labelId, for: id, required: true }, () => FIELD_TITLE),
            ]),
        })

        const label = page.getByText(FIELD_TITLE)
        await expect.element(label).toHaveAttribute('id', labelId)
        const row = label.element().parentElement!
        expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
        const style = getComputedStyle(label.element())
        expect(Number.parseFloat(style.lineHeight)).toBeGreaterThan(Number.parseFloat(style.fontSize))
        await userEvent.click(label)
        await expect.element(page.getByRole('checkbox', { name: FIELD_TITLE })).toBeChecked()
    })
})
