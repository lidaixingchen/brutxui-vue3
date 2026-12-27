import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { mount } from '@/test/browser-mount'
import FooterSection from './FooterSection.vue'
import type { FooterLinkGroup } from './types'
import '../../../dist/styles.css'

const MIN_TARGET_PX = 24
const COLUMN_WIDTH = '16rem'

it('短链接与操作保留点击范围，长链接在栏内换行', async () => {
    const links: FooterLinkGroup['links'] = [
        { label: 'A', href: '#alpha' },
        { label: 'B' },
        { label: 'ComponentInstallationReference', href: '#reference' },
    ]
    const wrapper = mount(defineComponent(() => () => h('div', { style: { width: COLUMN_WIDTH } }, [
        h(FooterSection, { linkGroups: [{ title: 'Docs', links }] }),
    ])))
    try {
        const targets = wrapper.element.querySelectorAll<HTMLElement>('li a, li button')
        expect(targets).toHaveLength(links.length)
        for (const target of targets) {
            const bounds = target.getBoundingClientRect()
            expect(bounds.width).toBeGreaterThanOrEqual(MIN_TARGET_PX)
            expect(bounds.height).toBeGreaterThanOrEqual(MIN_TARGET_PX)
            expect(target.scrollWidth).toBeLessThanOrEqual(target.clientWidth)
        }
        expect(wrapper.element.scrollWidth).toBeLessThanOrEqual(wrapper.element.clientWidth)
        targets[0].focus()
        await userEvent.tab()
        expect(document.activeElement).toBe(targets[1])
    } finally {
        wrapper.unmount()
    }
})
