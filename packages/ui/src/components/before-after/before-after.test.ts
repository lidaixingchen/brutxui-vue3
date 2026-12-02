import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import BeforeAfter from './BeforeAfter.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

describe('BeforeAfter', () => {
    it('renders before and after images', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
            },
            ...localeProvide,
        })
        const imgs = wrapper.findAll('img')
        expect(imgs).toHaveLength(2)
        expect(imgs[0].attributes('src')).toBe('/before.jpg')
        expect(imgs[1].attributes('src')).toBe('/after.jpg')
    })

    it('applies default root classes', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
            },
            ...localeProvide,
        })
        const classes = wrapper.classes()
        expect(classes).toContain('relative')
        expect(classes).toContain('overflow-hidden')
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('shadow-brutal')
        expect(classes).toContain('rounded-brutal')
    })

    it('renders range input', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
            },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect(input.exists()).toBe(true)
        expect(input.attributes('min')).toBe('0')
        expect(input.attributes('max')).toBe('100')
    })

    it('images have correct default alt text', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
            },
            ...localeProvide,
        })
        const imgs = wrapper.findAll('img')
        expect(imgs[0].attributes('alt')).toBe('Before')
        expect(imgs[1].attributes('alt')).toBe('After')
    })

    it('images use custom alt text when provided', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
                beforeAlt: 'Original',
                afterAlt: 'Modified',
            },
            ...localeProvide,
        })
        const imgs = wrapper.findAll('img')
        expect(imgs[0].attributes('alt')).toBe('Original')
        expect(imgs[1].attributes('alt')).toBe('Modified')
    })

    it('range input uses default value of 50', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
            },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('50')
    })

    it('range input uses custom defaultValue', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
                defaultValue: 75,
            },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('75')
    })

    it('disables range input when disabled prop is true', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
                disabled: true,
            },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).disabled).toBe(true)
    })

    it('renders handle with MoveHorizontal icon', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
            },
            ...localeProvide,
        })
        const handle = wrapper.find('.absolute.top-1\\/2')
        expect(handle.exists()).toBe(true)
    })

    it('merges custom class prop', () => {
        const wrapper = mount(BeforeAfter, {
            props: {
                before: '/before.jpg',
                after: '/after.jpg',
                class: 'custom-class',
            },
            ...localeProvide,
        })
        expect(wrapper.classes()).toContain('custom-class')
    })
})

describe('BeforeAfter orientation', () => {
    const baseProps = { before: '/before.jpg', after: '/after.jpg' }

    it('renders horizontal clipPath by default', () => {
        const wrapper = mount(BeforeAfter, { props: baseProps, ...localeProvide })
        const afterImg = wrapper.findAll('img')[1]
        const clipPath = afterImg.element.parentElement?.style.clipPath || ''
        expect(clipPath).toContain('inset(0 50% 0 0)')
    })

    it('renders vertical clipPath when orientation is vertical', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, orientation: 'vertical' },
            ...localeProvide,
        })
        const afterImg = wrapper.findAll('img')[1]
        const clipPath = afterImg.element.parentElement?.style.clipPath || ''
        expect(clipPath).toContain('inset(0 0 50% 0)')
    })

    it('renders vertical slider line in horizontal mode', () => {
        const wrapper = mount(BeforeAfter, { props: baseProps, ...localeProvide })
        const sliderLine = wrapper.find('.bg-brutal-fg')
        expect(sliderLine.classes()).toContain('top-0')
        expect(sliderLine.classes()).toContain('bottom-0')
        expect(sliderLine.classes()).toContain('w-[4px]')
        expect(sliderLine.classes()).toContain('-translate-x-1/2')
    })

    it('renders horizontal slider line in vertical mode', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, orientation: 'vertical' },
            ...localeProvide,
        })
        const sliderLine = wrapper.find('.bg-brutal-fg')
        expect(sliderLine.classes()).toContain('left-0')
        expect(sliderLine.classes()).toContain('right-0')
        expect(sliderLine.classes()).toContain('h-[4px]')
        expect(sliderLine.classes()).toContain('-translate-y-1/2')
    })

    it('positions handle at top-1/2 in horizontal mode', () => {
        const wrapper = mount(BeforeAfter, { props: baseProps, ...localeProvide })
        const handle = wrapper.find('.bg-brutal-primary')
        expect(handle.classes()).toContain('top-1/2')
        expect(handle.classes()).toContain('-translate-y-1/2')
    })

    it('positions handle at left-1/2 in vertical mode', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, orientation: 'vertical' },
            ...localeProvide,
        })
        const handle = wrapper.find('.bg-brutal-primary')
        expect(handle.classes()).toContain('left-1/2')
        expect(handle.classes()).toContain('-translate-x-1/2')
    })

    it('uses cursor-ew-resize for horizontal range input', () => {
        const wrapper = mount(BeforeAfter, { props: baseProps, ...localeProvide })
        const input = wrapper.find('input[type="range"]')
        expect(input.classes()).toContain('cursor-ew-resize')
    })

    it('uses cursor-ns-resize for vertical range input', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, orientation: 'vertical' },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect(input.classes()).toContain('cursor-ns-resize')
    })

    it('does not set writing-mode for horizontal range input', () => {
        const wrapper = mount(BeforeAfter, { props: baseProps, ...localeProvide })
        const input = wrapper.find('input[type="range"]')
        expect(input.attributes('style')).toBeUndefined()
    })

    it('applies writing-mode vertical-rl for vertical range input', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, orientation: 'vertical' },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect(input.attributes('style')).toContain('writing-mode: vertical-rl')
    })

    it('does not rotate handle icon in horizontal mode', () => {
        const wrapper = mount(BeforeAfter, { props: baseProps, ...localeProvide })
        const icon = wrapper.find('.bg-brutal-primary svg')
        expect(icon.classes()).not.toContain('rotate-90')
    })

    it('rotates handle icon 90 degrees in vertical mode', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, orientation: 'vertical' },
            ...localeProvide,
        })
        const icon = wrapper.find('.bg-brutal-primary svg')
        expect(icon.classes()).toContain('rotate-90')
    })
})

describe('BeforeAfter value normalization', () => {
    const baseProps = { before: '/before.jpg', after: '/after.jpg' }

    it('clamps defaultValue above 100', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, defaultValue: 150 },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('100')
    })

    it('clamps defaultValue below 0', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, defaultValue: -20 },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('0')
    })

    it('clamps modelValue out of range', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, modelValue: 150 },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('100')
    })

    it('does not reset dragged value when defaultValue changes in uncontrolled mode', async () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, defaultValue: 50 },
            ...localeProvide,
        })
        const input = wrapper.find('input[type="range"]')
        await input.setValue('30')
        expect((input.element as HTMLInputElement).value).toBe('30')

        // defaultValue 仅作初始值，后续更新不应重置用户拖动结果
        await wrapper.setProps({ defaultValue: 80 })
        expect((input.element as HTMLInputElement).value).toBe('30')
    })

    it('syncs modelValue changes in controlled mode', async () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, modelValue: 50 },
            ...localeProvide,
        })
        await wrapper.setProps({ modelValue: 75 })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('75')
    })

    it('retains the exact controlled percentage when control is released', async () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, modelValue: 40.5, defaultValue: 75 },
            ...localeProvide,
        })
        const input = wrapper.get<HTMLInputElement>('input[type="range"]')
        const divider = wrapper.get<HTMLElement>('.bg-brutal-fg')
        expect(input.element.valueAsNumber).toBe(40.5)
        expect(divider.element.style.left).toBe('40.5%')

        await wrapper.setProps({ modelValue: undefined })
        expect(input.element.valueAsNumber).toBe(40.5)
        await input.setValue('42')
        expect(divider.element.style.left).toBe('42%')
    })

    it('applies has-focus-visible ring on root', () => {
        const wrapper = mount(BeforeAfter, {
            props: baseProps,
            ...localeProvide,
        })
        const classes = wrapper.classes()
        expect(classes).toContain('has-[:focus-visible]:ring-3')
        expect(classes).toContain('has-[:focus-visible]:ring-brutal-ring')
        expect(classes).toContain('has-[:focus-visible]:ring-offset-2')
        expect(classes).toContain('has-[:focus-visible]:outline-hidden')
    })
})

describe('BeforeAfter endpoint visibility', () => {
    const baseProps = { before: '/before.jpg', after: '/after.jpg' }

    it.each([
        { value: 0, expectedClipInset: '100%' },
        { value: 100, expectedClipInset: '0%' },
    ])('keeps horizontal image split at $value while clamping the handle', ({ value, expectedClipInset }) => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, modelValue: value },
            ...localeProvide,
        })
        const line = wrapper.find<HTMLElement>('.bg-brutal-fg')
        const handle = wrapper.find<HTMLElement>('.bg-brutal-primary')
        const clippedAfterImage = wrapper.findAll('img')[1].element.parentElement

        expect(line.element.style.left).toBe(`${value}%`)
        expect(handle.element.style.getPropertyValue('--before-after-handle-position')).toBe(`${value}%`)
        expect(handle.classes().join(' ')).toContain('left-[clamp(')
        expect(handle.classes()).toContain('h-[var(--before-after-handle-size)]')
        expect(handle.classes()).toContain('w-[var(--before-after-handle-size)]')
        expect(clippedAfterImage?.style.clipPath).toContain(`inset(0 ${expectedClipInset} 0 0)`)
    })

    it.each([
        { value: 0, expectedClipInset: '100%' },
        { value: 100, expectedClipInset: '0%' },
    ])('keeps vertical image split at $value while clamping the handle', ({ value, expectedClipInset }) => {
        const wrapper = mount(BeforeAfter, {
            props: { ...baseProps, modelValue: value, orientation: 'vertical' },
            ...localeProvide,
        })
        const line = wrapper.find<HTMLElement>('.bg-brutal-fg')
        const handle = wrapper.find<HTMLElement>('.bg-brutal-primary')
        const clippedAfterImage = wrapper.findAll('img')[1].element.parentElement

        expect(line.element.style.top).toBe(`${value}%`)
        expect(handle.element.style.getPropertyValue('--before-after-handle-position')).toBe(`${value}%`)
        expect(handle.classes().join(' ')).toContain('top-[clamp(')
        expect(handle.classes()).toContain('h-[var(--before-after-handle-size)]')
        expect(handle.classes()).toContain('w-[var(--before-after-handle-size)]')
        expect(clippedAfterImage?.style.clipPath).toContain(`inset(0 0 ${expectedClipInset} 0)`)
    })
})
