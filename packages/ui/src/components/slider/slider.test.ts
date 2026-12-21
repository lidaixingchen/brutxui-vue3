import { enableAutoUnmount, mount } from '@vue/test-utils'
import Slider from './Slider.vue'
import {
    sliderTrackVariants,
    sliderThumbVariants,
    sliderThumbNotchVariants,
} from './slider-variants'

enableAutoUnmount(afterEach)

function getTooltip() {
    return document.querySelector<HTMLElement>('[role="tooltip"]')
}

describe('Slider 调音台推子与工控指示刻槽', () => {
    it('轨道应用冲压凹槽阴影（滑块深陷导轨内部）', () => {
        expect(sliderTrackVariants().split(/\s+/)).toContain('shadow-brutal-inset')
        expect(sliderTrackVariants().split(/\s+/)).not.toContain('shadow-brutal-sm')
    })

    it('滑块移除渐变伪条纹并应用立体推子样式与居中对齐', () => {
        const classTokens = sliderThumbVariants().split(/\s+/)
        expect(
            classTokens.some(c => c.includes('repeating-linear-gradient')),
        ).toBe(false)
        expect(classTokens).toContain('border-3')
        expect(classTokens).toContain('border-brutal')
        expect(classTokens).toContain('shadow-brutal-sm')
        expect(classTokens).toContain('flex')
        expect(classTokens).toContain('items-center')
        expect(classTokens).toContain('justify-center')
    })

    it('工控指示刻槽根据 orientation 与 size 输出准确尺寸与前景色', () => {
        const hDefault = sliderThumbNotchVariants({ orientation: 'horizontal', size: 'default' }).split(/\s+/)
        expect(hDefault).toContain('w-0.5')
        expect(hDefault).toContain('h-3')
        expect(hDefault).toContain('bg-current')
        expect(hDefault).toContain('rounded-brutal')
        expect(hDefault).toContain('pointer-events-none')

        const vDefault = sliderThumbNotchVariants({ orientation: 'vertical', size: 'default' }).split(/\s+/)
        expect(vDefault).toContain('h-0.5')
        expect(vDefault).toContain('w-3')

        const hSm = sliderThumbNotchVariants({ orientation: 'horizontal', size: 'sm' }).split(/\s+/)
        expect(hSm).toContain('w-0.5')
        expect(hSm).toContain('h-2')

        const hLg = sliderThumbNotchVariants({ orientation: 'horizontal', size: 'lg' }).split(/\s+/)
        expect(hLg).toContain('w-0.5')
        expect(hLg).toContain('h-4')

        const vSm = sliderThumbNotchVariants({ orientation: 'vertical', size: 'sm' }).split(/\s+/)
        expect(vSm).toContain('h-0.5')
        expect(vSm).toContain('w-2')

        const vLg = sliderThumbNotchVariants({ orientation: 'vertical', size: 'lg' }).split(/\s+/)
        expect(vLg).toContain('h-0.5')
        expect(vLg).toContain('w-4')
    })

    it('挂载组件渲染 thumb 内部工控刻槽 data-slider-thumb-notch', () => {
        const wrapper = mount(Slider, { attachTo: document.body })
        const notch = wrapper.find('[data-slider-thumb-notch]')
        expect(notch.exists()).toBe(true)
        expect(notch.attributes('aria-hidden')).toBe('true')
    })
})

describe('Slider', () => {
    it('将外部名称、说明及动态读数绑定到实际焦点 thumb', async (): Promise<void> => {
        const wrapper = mount(Slider, {
            props: {
                modelValue: [1], min: 1, max: 3,
                ariaLabelledby: 'chart-title', ariaDescribedby: 'chart-help',
                getValueText: (value: number): string => `第 ${value} 项`,
                showTooltip: true,
            },
            attachTo: document.body,
        })
        const thumb = wrapper.get('[role="slider"]')
        expect(thumb.attributes('aria-labelledby')).toBe('chart-title')
        expect(thumb.attributes('aria-describedby')).toBe('chart-help')
        expect(thumb.attributes('aria-valuetext')).toBe('第 1 项')
        await thumb.trigger('focus')
        expect(thumb.attributes('aria-describedby')).toContain('chart-help ')
        await wrapper.setProps({ modelValue: [3] })
        expect(thumb.attributes('aria-valuetext')).toBe('第 3 项')
        await thumb.trigger('blur')
        expect(thumb.attributes('aria-describedby')).toBe('chart-help')
        wrapper.unmount()
    })

    it('renders with slider role', () => {
        const wrapper = mount(Slider, {
            attachTo: document.body,
        })
        expect(wrapper.find('[role="slider"]').exists()).toBe(true)
    })

    it('emits update:modelValue on ArrowRight', async () => {
        const wrapper = mount(Slider, {
            props: {
                modelValue: [50],
                min: 0,
                max: 100,
                step: 1,
            },
            attachTo: document.body,
        })
        const sliderImpl = wrapper.find('[data-slider-impl]')
        await sliderImpl.trigger('keydown', { key: 'ArrowRight' })
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
    })

    it('emits update:modelValue on ArrowLeft', async () => {
        const wrapper = mount(Slider, {
            props: {
                modelValue: [50],
                min: 0,
                max: 100,
                step: 1,
            },
            attachTo: document.body,
        })
        const sliderImpl = wrapper.find('[data-slider-impl]')
        await sliderImpl.trigger('keydown', { key: 'ArrowLeft' })
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
    })

    it('applies custom class', () => {
        const wrapper = mount(Slider, {
            props: { class: 'custom-class' },
            attachTo: document.body,
        })
        expect(wrapper.classes()).toContain('custom-class')
    })

    it('respects disabled prop', () => {
        const wrapper = mount(Slider, {
            props: { disabled: true },
            attachTo: document.body,
        })
        const el = wrapper.find('[role="slider"]')
        expect(el.attributes('data-disabled') !== undefined || el.attributes('aria-disabled') === 'true').toBe(true)
    })

    it('measures horizontal marks, fill and tooltip from the RTL start edge', async () => {
        const wrapper = mount(Slider, {
            attrs: { dir: 'rtl' },
            props: { modelValue: [25], marks: [0, 25, 100], showTooltip: true },
        })
        const marks = wrapper.findAll<HTMLElement>('[data-slider-mark]')
        expect(marks.map(mark => mark.element.style.right)).toEqual(['0%', '25%', '100%'])

        const range = wrapper.findAll<HTMLElement>('span').find(node => node.element.style.width === '25%')!
        expect(range.element.style.right).toBe('0%')
        expect(range.element.style.left).toBe('75%')

        await wrapper.get('[role="slider"]').trigger('focus')
        const tooltip = getTooltip()
        expect(tooltip?.textContent).toBe('25')
        expect(wrapper.get('[role="slider"]').attributes('aria-describedby')).toBe(tooltip?.id)
        wrapper.unmount()
    })

    describe('orientation', () => {
        it('defaults to horizontal', () => {
            const wrapper = mount(Slider, { attachTo: document.body })
            const classes = wrapper.classes()
            expect(classes).toContain('items-center')
            expect(classes).toContain('w-full')
            expect(classes).not.toContain('flex-col')
        })

        it('applies flex-col h-full justify-center classes when vertical', () => {
            const wrapper = mount(Slider, {
                props: { orientation: 'vertical' },
                attachTo: document.body,
            })
            const classes = wrapper.classes()
            expect(classes).toContain('flex-col')
            expect(classes).toContain('h-full')
            expect(classes).toContain('justify-center')
        })

        it('passes orientation to SliderRootPrimitive (data-orientation on slider impl)', () => {
            const wrapper = mount(Slider, {
                props: { orientation: 'vertical' },
                attachTo: document.body,
            })
            const sliderImpl = wrapper.find('[data-slider-impl]')
            expect(sliderImpl.attributes('data-orientation')).toBe('vertical')
        })

        it('sets data-orientation horizontal by default on slider impl', () => {
            const wrapper = mount(Slider, { attachTo: document.body })
            const sliderImpl = wrapper.find('[data-slider-impl]')
            expect(sliderImpl.attributes('data-orientation')).toBe('horizontal')
        })

        it('sets aria-orientation on thumb', () => {
            const wrapper = mount(Slider, {
                props: { orientation: 'vertical' },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            expect(thumb.attributes('aria-orientation')).toBe('vertical')
        })

        it('track has w-full h-[var] for horizontal', () => {
            const wrapper = mount(Slider, { attachTo: document.body })
            const track = wrapper.find('[data-slider-impl] > span')
            expect(track.exists()).toBe(true)
        })
    })

    describe('marks', () => {
        it('does not render marks when marks prop is undefined', () => {
            const wrapper = mount(Slider, { attachTo: document.body })
            const marks = wrapper.findAll('[data-slider-mark]')
            expect(marks.length).toBe(0)
        })

        it('renders marks for each value in marks prop', () => {
            const wrapper = mount(Slider, {
                props: { marks: [0, 25, 50, 75, 100] },
                attachTo: document.body,
            })
            const marks = wrapper.findAll('[data-slider-mark]')
            expect(marks.length).toBe(5)
        })

        it('positions marks with left percentage for horizontal', () => {
            const wrapper = mount(Slider, {
                props: { marks: [25, 75], min: 0, max: 100 },
                attachTo: document.body,
            })
            const marks = wrapper.findAll('[data-slider-mark]')
            expect(marks[0].attributes('style')).toContain('left: 25%')
            expect(marks[1].attributes('style')).toContain('left: 75%')
        })

        it('positions marks with bottom percentage for vertical', () => {
            const wrapper = mount(Slider, {
                props: { marks: [25, 75], min: 0, max: 100, orientation: 'vertical' },
                attachTo: document.body,
            })
            const marks = wrapper.findAll('[data-slider-mark]')
            expect(marks[0].attributes('style')).toContain('bottom: 25%')
            expect(marks[1].attributes('style')).toContain('bottom: 75%')
        })

        it('computes mark position relative to min and max', () => {
            const wrapper = mount(Slider, {
                props: { marks: [1, 3], min: 0, max: 4 },
                attachTo: document.body,
            })
            const marks = wrapper.findAll('[data-slider-mark]')
            expect(marks[0].attributes('style')).toContain('left: 25%')
            expect(marks[1].attributes('style')).toContain('left: 75%')
        })

        it('clamps out-of-bound marks to 0% and 100%', () => {
            const wrapper = mount(Slider, {
                props: { marks: [-20, 150], min: 0, max: 100 },
                attachTo: document.body,
            })
            const marks = wrapper.findAll('[data-slider-mark]')
            expect(marks[0].attributes('style')).toContain('left: 0%')
            expect(marks[1].attributes('style')).toContain('left: 100%')
        })
    })

    describe('multi-thumb aria-label', () => {
        it('assigns numbered aria-labels when multiple thumbs exist', () => {
            const wrapper = mount(Slider, {
                props: { ariaLabel: 'Range', modelValue: [20, 80] },
                attachTo: document.body,
            })
            const thumbs = wrapper.findAll('[role="slider"]')
            expect(thumbs.length).toBe(2)
            expect(thumbs[0].attributes('aria-label')).toBe('Range 1')
            expect(thumbs[1].attributes('aria-label')).toBe('Range 2')
        })

        it('assigns single aria-label when single thumb exists', () => {
            const wrapper = mount(Slider, {
                props: { ariaLabel: 'Volume', modelValue: [50] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            expect(thumb.attributes('aria-label')).toBe('Volume')
        })
    })

    describe('tooltip', () => {
        it('does not render tooltip when showTooltip is false', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: false, modelValue: [50] },
                attachTo: document.body,
            })
            await wrapper.get('[role="slider"]').trigger('focus')
            expect(getTooltip()).toBeNull()
        })

        it('does not render tooltip initially when showTooltip is true', () => {
            mount(Slider, {
                props: { showTooltip: true, modelValue: [50] },
                attachTo: document.body,
            })
            expect(getTooltip()).toBeNull()
        })

        it('renders tooltip on thumb focus', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('focus')
            expect(getTooltip()).not.toBeNull()
        })

        it('tooltip displays current thumb value', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [42] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('focus')
            expect(getTooltip()?.textContent).toBe('42')
        })

        it('hides tooltip on thumb blur', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('focus')
            expect(getTooltip()).not.toBeNull()
            await thumb.trigger('blur')
            expect(getTooltip()).toBeNull()
        })

        it('renders tooltip on pointerenter', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('pointerenter')
            expect(getTooltip()).not.toBeNull()
        })

        it('hides tooltip on pointerleave', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('pointerenter')
            expect(getTooltip()).not.toBeNull()
            await thumb.trigger('pointerleave')
            expect(getTooltip()).toBeNull()
        })

        it('tooltip has pointer-events-none class', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50] },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('focus')
            expect(getTooltip()?.classList.contains('pointer-events-none')).toBe(true)
        })

        it('提示优先跟随焦点，失焦后回到悬停滑钮，移除滑钮时清理浮层', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [20, 80], ariaDescribedby: 'help' },
                attachTo: document.body,
            })
            const [first, last] = wrapper.findAll('[role="slider"]')
            await first.trigger('focus')
            await last.trigger('pointerenter')
            const id = getTooltip()?.id
            expect(getTooltip()?.textContent).toBe('20')
            expect(first.attributes('aria-describedby')).toBe(`help ${id}`)
            expect(last.attributes('aria-describedby')).toBe('help')
            await first.trigger('blur')
            expect(getTooltip()?.textContent).toBe('80')
            expect(last.attributes('aria-describedby')).toBe(`help ${id}`)
            await wrapper.setProps({ modelValue: [20] })
            expect(getTooltip()).toBeNull()
            await wrapper.setProps({ modelValue: [20, 60] })
            expect(getTooltip()).toBeNull()
        })

        it('旧滑钮的离开事件保留另一指针当前悬停的提示', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [20, 80] },
                attachTo: document.body,
            })
            const [first, last] = wrapper.findAll('[role="slider"]')
            await first.trigger('pointerenter')
            await last.trigger('pointerenter')
            await first.trigger('pointerleave')
            expect(getTooltip()?.textContent).toBe('80')
            await last.trigger('pointerleave')
            expect(getTooltip()).toBeNull()
        })

        it('切换横竖方向后移除旧滑钮的提示关联', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50], ariaDescribedby: 'help' },
                attachTo: document.body,
            })
            await wrapper.get('[role="slider"]').trigger('pointerenter')
            expect(getTooltip()).not.toBeNull()
            await wrapper.setProps({ orientation: 'vertical' })
            expect(getTooltip()).toBeNull()
            expect(wrapper.get('[role="slider"]').attributes('aria-describedby')).toBe('help')
        })

        it('禁用和卸载时收起浮层，保留外部说明', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50], ariaDescribedby: 'help' },
                attachTo: document.body,
            })
            const thumb = wrapper.get('[role="slider"]')
            await thumb.trigger('focus')
            expect(getTooltip()).not.toBeNull()
            await wrapper.setProps({ disabled: true })
            expect(getTooltip()).toBeNull()
            expect(thumb.attributes('aria-describedby')).toBe('help')
            await wrapper.setProps({ disabled: false })
            await thumb.trigger('focus')
            expect(getTooltip()).not.toBeNull()
            wrapper.unmount()
            expect(getTooltip()).toBeNull()
        })

        it('tooltip updates value when modelValue prop changes', async () => {
            const wrapper = mount(Slider, {
                props: { showTooltip: true, modelValue: [50], min: 0, max: 100, step: 1 },
                attachTo: document.body,
            })
            const thumb = wrapper.find('[role="slider"]')
            await thumb.trigger('focus')
            expect(getTooltip()?.textContent).toBe('50')

            await wrapper.setProps({ modelValue: [75] } as any)
            expect(getTooltip()?.textContent).toBe('75')
        })
    })

    describe('range style', () => {
        it('fills from min to value for single thumb horizontal', () => {
            const wrapper = mount(Slider, {
                props: { modelValue: [60], min: 0, max: 100 },
                attachTo: document.body,
            })
            const range = wrapper.findAll('span').find(el => el.attributes('style')?.includes('width: 60%'))
            expect(range).toBeDefined()
            expect(range!.attributes('style')).toContain('left: 0%')
            expect(range!.attributes('style')).toContain('width: 60%')
        })

        it('fills between two values for dual thumb', () => {
            const wrapper = mount(Slider, {
                props: { modelValue: [25, 75], min: 0, max: 100 },
                attachTo: document.body,
            })
            const range = wrapper.findAll('span').find(el => el.attributes('style')?.includes('width: 50%'))
            expect(range).toBeDefined()
            expect(range!.attributes('style')).toContain('left: 25%')
        })

        it('uses bottom/height positioning for vertical orientation', () => {
            const wrapper = mount(Slider, {
                props: { modelValue: [60], min: 0, max: 100, orientation: 'vertical' },
                attachTo: document.body,
            })
            const range = wrapper.findAll('span').find(el => el.attributes('style')?.includes('height: 60%'))
            expect(range).toBeDefined()
            expect(range!.attributes('style')).toContain('bottom: 0%')
            expect(range!.attributes('style')).toContain('height: 60%')
        })

        it('clamps values outside [min, max] to 0%~100%', () => {
            const wrapper = mount(Slider, {
                props: { modelValue: [120], min: 0, max: 100 },
                attachTo: document.body,
            })
            const range = wrapper.findAll('span').find(el => el.attributes('style')?.includes('width: 100%'))
            expect(range).toBeDefined()
        })
    })

    describe('currentValue normalization', () => {
        it('renders single thumb and exposes [min] when modelValue is empty array', () => {
            const wrapper = mount(Slider, {
                props: { modelValue: [], min: 10, max: 100 },
                attachTo: document.body,
            })

            expect(wrapper.findAll('[role="slider"]').length).toBe(1)
            expect(wrapper.vm.currentValue).toEqual([10])
        })

        it('renders single thumb and exposes [min] when modelValue is not provided', () => {
            const wrapper = mount(Slider, {
                props: { min: 10, max: 100 },
                attachTo: document.body,
            })

            expect(wrapper.findAll('[role="slider"]').length).toBe(1)
            expect(wrapper.vm.currentValue).toEqual([10])
        })

        it('exposes effective modelValue when modelValue is provided', () => {
            const wrapper = mount(Slider, {
                props: { modelValue: [25, 75], min: 0, max: 100 },
                attachTo: document.body,
            })

            expect(wrapper.findAll('[role="slider"]').length).toBe(2)
            expect(wrapper.vm.currentValue).toEqual([25, 75])
        })
    })
})
