import { afterEach, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import BeforeAfter from './BeforeAfter.vue'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const sources = { before: '/before.jpg', after: '/after.jpg' }

beforeEach(() => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
})

afterEach(() => {
    vi.restoreAllMocks()
})

async function mountLoaded(props: InstanceType<typeof BeforeAfter>['$props']) {
    const wrapper = mount(BeforeAfter, { props, ...localeProvide })
    await Promise.all(wrapper.findAll('img').map(image => image.trigger('load')))
    return wrapper
}

describe('BeforeAfter', () => {
    it('renders before and after images', async () => {
        const wrapper = await mountLoaded(sources)
        const imgs = wrapper.findAll('img')
        expect(imgs).toHaveLength(2)
        expect(imgs[0].attributes('src')).toBe('/before.jpg')
        expect(imgs[1].attributes('src')).toBe('/after.jpg')
    })

    it('applies default root classes', async () => {
        const wrapper = await mountLoaded(sources)
        const classes = wrapper.classes()
        expect(classes).toContain('relative')
        expect(classes).toContain('overflow-hidden')
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('shadow-brutal')
        expect(classes).toContain('rounded-brutal')
    })

    it('把外部名称与说明交给焦点滑块，并朗读效果图可见百分比', async () => {
        const wrapper = await mountLoaded({
            ...sources,
            ariaLabel: '  Print preview  ',
            ariaLabelledby: '  heading  ',
            ariaDescribedby: '  instructions  ',
            modelValue: 42.5,
        })
        const slider = wrapper.get('input')
        expect(slider.attributes('aria-labelledby')).toBe('heading')
        expect(slider.attributes('aria-describedby')).toBe('instructions')
        expect(slider.attributes('aria-label')).toBeUndefined()
        expect(slider.attributes('aria-valuetext')).toBe('After image 42.5% visible')
        await wrapper.setProps({ ariaLabelledby: ' ', ariaDescribedby: ' ', modelValue: 100 })
        expect(slider.attributes('aria-labelledby')).toBeUndefined()
        expect(slider.attributes('aria-describedby')).toBeUndefined()
        expect(slider.attributes('aria-label')).toBe('Print preview')
        expect(slider.attributes('aria-valuetext')).toBe('After image 100% visible')
        await wrapper.setProps({ ariaLabel: ' ' })
        expect(slider.attributes('aria-label')).toBe(en.beforeAfter.comparisonSlider)
    })

    it('禁用时显示锁定图标，切回可操作状态后恢复方向箭头', async () => {
        const wrapper = await mountLoaded({ ...sources, disabled: true, orientation: 'vertical' })
        expect(wrapper.get('.lucide-lock-keyhole').attributes('aria-hidden')).toBe('true')
        expect(wrapper.find('.lucide-move-horizontal').exists()).toBe(false)
        await wrapper.setProps({ disabled: false })
        expect(wrapper.get('.lucide-move-horizontal').attributes('aria-hidden')).toBe('true')
        expect(wrapper.find('.lucide-lock-keyhole').exists()).toBe(false)
    })

    it('renders range input', async () => {
        const wrapper = await mountLoaded(sources)
        const input = wrapper.find('input[type="range"]')
        expect(input.exists()).toBe(true)
        expect(input.attributes('min')).toBe('0')
        expect(input.attributes('max')).toBe('100')
    })

    it('images have correct default alt text', async () => {
        const wrapper = await mountLoaded(sources)
        const imgs = wrapper.findAll('img')
        expect(imgs[0].attributes('alt')).toBe('Before')
        expect(imgs[1].attributes('alt')).toBe('After')
    })

    it('images use custom alt text when provided', async () => {
        const wrapper = await mountLoaded({
            ...sources,
            beforeAlt: 'Original',
            afterAlt: 'Modified',
        })
        const imgs = wrapper.findAll('img')
        expect(imgs[0].attributes('alt')).toBe('Original')
        expect(imgs[1].attributes('alt')).toBe('Modified')
    })

    it('range input uses default value of 50', async () => {
        const wrapper = await mountLoaded(sources)
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('50')
    })

    it('range input uses custom defaultValue', async () => {
        const wrapper = await mountLoaded({
            ...sources,
            defaultValue: 75,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('75')
    })

    it('disables range input when disabled prop is true', async () => {
        const wrapper = await mountLoaded({
            ...sources,
            disabled: true,
        })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).disabled).toBe(true)
    })

    it('renders handle with MoveHorizontal icon', async () => {
        const wrapper = await mountLoaded(sources)
        const handle = wrapper.find('.absolute.top-1\\/2')
        expect(handle.exists()).toBe(true)
    })

    it('merges custom class prop', async () => {
        const wrapper = await mountLoaded({
            ...sources,
            class: 'custom-class',
        })
        expect(wrapper.classes()).toContain('custom-class')
    })
})

describe('BeforeAfter orientation', () => {

    it('renders horizontal clipPath by default', async () => {
        const wrapper = await mountLoaded(sources)
        const afterImg = wrapper.findAll('img')[1]
        const clipPath = afterImg.element.parentElement?.style.clipPath || ''
        expect(clipPath).toContain('inset(0 50% 0 0)')
    })

    it('renders vertical clipPath when orientation is vertical', async () => {
        const wrapper = await mountLoaded({ ...sources, orientation: 'vertical' })
        const afterImg = wrapper.findAll('img')[1]
        const clipPath = afterImg.element.parentElement?.style.clipPath || ''
        expect(clipPath).toContain('inset(0 0 50% 0)')
    })

    it('renders vertical slider line in horizontal mode', async () => {
        const wrapper = await mountLoaded(sources)
        const sliderLine = wrapper.find('.bg-brutal-fg')
        expect(sliderLine.classes()).toContain('top-0')
        expect(sliderLine.classes()).toContain('bottom-0')
        expect(sliderLine.classes()).toContain('w-[4px]')
        expect(sliderLine.classes()).toContain('-translate-x-1/2')
    })

    it('renders horizontal slider line in vertical mode', async () => {
        const wrapper = await mountLoaded({ ...sources, orientation: 'vertical' })
        const sliderLine = wrapper.find('.bg-brutal-fg')
        expect(sliderLine.classes()).toContain('left-0')
        expect(sliderLine.classes()).toContain('right-0')
        expect(sliderLine.classes()).toContain('h-[4px]')
        expect(sliderLine.classes()).toContain('-translate-y-1/2')
    })

    it('positions handle at top-1/2 in horizontal mode', async () => {
        const wrapper = await mountLoaded(sources)
        const handle = wrapper.find('.bg-brutal-primary')
        expect(handle.classes()).toContain('top-1/2')
        expect(handle.classes()).toContain('-translate-y-1/2')
    })

    it('positions handle at left-1/2 in vertical mode', async () => {
        const wrapper = await mountLoaded({ ...sources, orientation: 'vertical' })
        const handle = wrapper.find('.bg-brutal-primary')
        expect(handle.classes()).toContain('left-1/2')
        expect(handle.classes()).toContain('-translate-x-1/2')
    })

    it('uses cursor-ew-resize for horizontal range input', async () => {
        const wrapper = await mountLoaded(sources)
        const input = wrapper.find('input[type="range"]')
        expect(input.classes()).toContain('cursor-ew-resize')
    })

    it('uses cursor-ns-resize for vertical range input', async () => {
        const wrapper = await mountLoaded({ ...sources, orientation: 'vertical' })
        const input = wrapper.find('input[type="range"]')
        expect(input.classes()).toContain('cursor-ns-resize')
    })

    it('does not set writing-mode for horizontal range input', async () => {
        const wrapper = await mountLoaded(sources)
        const input = wrapper.find('input[type="range"]')
        expect(input.attributes('style')).toBeUndefined()
    })

    it('applies writing-mode vertical-rl for vertical range input', async () => {
        const wrapper = await mountLoaded({ ...sources, orientation: 'vertical' })
        const input = wrapper.find('input[type="range"]')
        expect(input.attributes('style')).toContain('writing-mode: vertical-rl')
    })

    it('does not rotate handle icon in horizontal mode', async () => {
        const wrapper = await mountLoaded(sources)
        const icon = wrapper.find('.bg-brutal-primary svg')
        expect(icon.classes()).not.toContain('rotate-90')
    })

    it('rotates handle icon 90 degrees in vertical mode', async () => {
        const wrapper = await mountLoaded({ ...sources, orientation: 'vertical' })
        const icon = wrapper.find('.bg-brutal-primary svg')
        expect(icon.classes()).toContain('rotate-90')
    })
})

describe('BeforeAfter value normalization', () => {

    it('clamps defaultValue above 100', async () => {
        const wrapper = await mountLoaded({ ...sources, defaultValue: 150 })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('100')
    })

    it('clamps defaultValue below 0', async () => {
        const wrapper = await mountLoaded({ ...sources, defaultValue: -20 })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('0')
    })

    it('clamps modelValue out of range', async () => {
        const wrapper = await mountLoaded({ ...sources, modelValue: 150 })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('100')
    })

    it('does not reset dragged value when defaultValue changes in uncontrolled mode', async () => {
        const wrapper = await mountLoaded({ ...sources, defaultValue: 50 })
        const input = wrapper.find('input[type="range"]')
        await input.setValue('30')
        expect((input.element as HTMLInputElement).value).toBe('30')

        // defaultValue 仅作初始值，后续更新不应重置用户拖动结果
        await wrapper.setProps({ defaultValue: 80 })
        expect((input.element as HTMLInputElement).value).toBe('30')
    })

    it('syncs modelValue changes in controlled mode', async () => {
        const wrapper = await mountLoaded({ ...sources, modelValue: 50 })
        await wrapper.setProps({ modelValue: 75 })
        const input = wrapper.find('input[type="range"]')
        expect((input.element as HTMLInputElement).value).toBe('75')
    })

    it('retains the exact controlled percentage when control is released', async () => {
        const wrapper = await mountLoaded({ ...sources, modelValue: 40.5, defaultValue: 75 })
        const input = wrapper.get<HTMLInputElement>('input[type="range"]')
        const divider = wrapper.get<HTMLElement>('.bg-brutal-fg')
        expect(input.element.valueAsNumber).toBe(40.5)
        expect(divider.element.style.left).toBe('40.5%')

        await wrapper.setProps({ modelValue: undefined })
        expect(input.element.valueAsNumber).toBe(40.5)
        await input.setValue('42')
        expect(divider.element.style.left).toBe('42%')
    })

    it('applies has-focus-visible ring on root', async () => {
        const wrapper = await mountLoaded(sources)
        const classes = wrapper.classes()
        expect(classes).toContain('has-[:focus-visible]:ring-3')
        expect(classes).toContain('has-[:focus-visible]:ring-brutal-ring')
        expect(classes).toContain('has-[:focus-visible]:ring-offset-2')
        expect(classes).toContain('has-[:focus-visible]:outline-hidden')
    })
})

describe('BeforeAfter endpoint visibility', () => {

    it.each([
        { value: 0, expectedClipInset: '100%' },
        { value: 100, expectedClipInset: '0%' },
    ])('keeps horizontal image split at $value while clamping the handle', async ({ value, expectedClipInset }) => {
        const wrapper = await mountLoaded({ ...sources, modelValue: value })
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
    ])('keeps vertical image split at $value while clamping the handle', async ({ value, expectedClipInset }) => {
        const wrapper = await mountLoaded({ ...sources, modelValue: value, orientation: 'vertical' })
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

describe('BeforeAfter 图片可用性', () => {
    const illustrations = { ...sources, beforeAlt: 'Sketch', afterAlt: 'Print' }

    it('等待两次加载完成后才提供可操作的对比滑块', async () => {
        const wrapper = mount(BeforeAfter, { props: illustrations, ...localeProvide })
        const [before, after] = wrapper.findAll('img')
        expect(wrapper.get('[role="status"]').attributes('aria-label')).toBe(en.image.loading)
        expect(wrapper.find('input').exists()).toBe(false)
        await after.trigger('load')
        expect(after.element.parentElement!.style.clipPath).toBe('')
        expect(wrapper.find('input').exists()).toBe(false)
        await before.trigger('load')
        expect(wrapper.get('input').element.value).toBe('50')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it.each(['before', 'after'] as const)('%s 失败时展开另一张，换源后恢复用户最后的位置', async side => {
        const wrapper = await mountLoaded(illustrations)
        await wrapper.get('input').setValue('36')
        const oldSource = wrapper.get(`img[src="${illustrations[side]}"]`)
        await wrapper.setProps({ [side]: '/missing.jpg' })
        await wrapper.get('img[src="/missing.jpg"]').trigger('error')
        expect(wrapper.find('input').exists()).toBe(false)
        const available = wrapper.get('img')
        expect(available.attributes('alt')).toBe(side === 'before' ? 'Print' : 'Sketch')
        expect(available.element.parentElement!.style.clipPath).toBe('')
        expect(wrapper.get('[role="status"]').text()).toContain(side === 'before' ? 'Sketch' : 'Print')
        await wrapper.setProps({ [side]: '/new.jpg' })
        await oldSource.trigger('load')
        expect(wrapper.find('input').exists()).toBe(false)
        await wrapper.get('img[src="/new.jpg"]').trigger('load')
        expect(wrapper.get('input').element.value).toBe('36')
        expect(wrapper.emitted('update:modelValue')).toEqual([[36]])
    })

    it('两个地址都为空时只显示一份带替代文本的失败提示', () => {
        const wrapper = mount(BeforeAfter, {
            props: { ...illustrations, before: ' ', after: '' },
            ...localeProvide,
        })
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.find('input').exists()).toBe(false)
        const feedback = wrapper.get('[role="img"]')
        expect(feedback.attributes('aria-label')).toContain('Sketch')
        expect(feedback.attributes('aria-label')).toContain('Print')
        expect(feedback.attributes('aria-label')).toContain(en.image.loadFailed)
    })
})
