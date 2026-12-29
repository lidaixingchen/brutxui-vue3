import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import BreadcrumbItem from './BreadcrumbItem.vue'
import BreadcrumbLink from './BreadcrumbLink.vue'
import BreadcrumbList from './BreadcrumbList.vue'
import BreadcrumbPage from './BreadcrumbPage.vue'
import BreadcrumbSeparator from './BreadcrumbSeparator.vue'

const COLUMN_WIDTHS = [180, 288, 360]
const LONG_LABEL = 'InternationalisationModuleName'.repeat(3)

describe('面包屑在窄栏内排版', () => {
    it.each(['ltr', 'rtl'])('在 %s 方向完整显示长标签，分隔符跟随后项换行', dir => {
        const wrapper = mount(defineComponent({
            render: () => h(BreadcrumbList, { dir }, () => [
                h(BreadcrumbItem, () => h(BreadcrumbLink, { href: '#' }, () => '首页')),
                h(BreadcrumbSeparator),
                h(BreadcrumbItem, () => h(BreadcrumbLink, { href: '#' }, () => LONG_LABEL)),
                h(BreadcrumbSeparator, () => '→'),
                h(BreadcrumbItem, () => h(BreadcrumbPage, () => '当前项目')),
            ]),
        }))
        try {
            const list = wrapper.element as HTMLElement
            const separators = list.querySelectorAll('[data-brutx-breadcrumb-separator]')
            expect(separators).toHaveLength(2)
            const paths = list.querySelectorAll(':scope > li')
            expect(paths).toHaveLength(separators.length + 1)
            expect(list.querySelector('li li')).toBeNull()
            expect(paths[0]?.textContent).toBe('首页')
            for (const [index, separator] of separators.entries()) {
                const path = paths[index + 1]
                expect(separator.parentElement).toBe(path)
                expect(separator.getAttribute('aria-hidden')).toBe('true')
                expect(path?.querySelector('a, [aria-current="page"]')).not.toBeNull()
            }
            for (const width of COLUMN_WIDTHS) {
                list.style.width = `${width}px`
                expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth)
                for (const separator of separators) {
                    const marker = separator.getBoundingClientRect()
                    const item = separator.nextElementSibling!.getBoundingClientRect()
                    expect(marker.top).toBeLessThan(item.bottom)
                    expect(marker.bottom).toBeGreaterThan(item.top)
                }
            }
        } finally {
            wrapper.unmount()
        }
    })
})
