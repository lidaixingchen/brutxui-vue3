import { expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@/test/browser-mount'
import BrutalShape from './BrutalShape.vue'
import '../../../dist/styles.css'

it('图形随窄容器等比缩小，在宽容器中保持指定尺寸', () => {
    const narrow = 42
    const size = 100
    const wrapper = mount({
        render: () => h('div', { style: { width: `${narrow}px` } }, [
            h(BrutalShape, { name: 'seal-badge', size }),
        ]),
    })
    try {
        const shape = wrapper.element.querySelector('svg')!
        expect(shape.getBoundingClientRect()).toMatchObject({ width: narrow, height: narrow })
        const parent = wrapper.element as HTMLElement
        parent.style.width = `${size * 2}px`
        expect(shape.getBoundingClientRect()).toMatchObject({ width: size, height: size })
    } finally {
        wrapper.unmount()
    }
})
