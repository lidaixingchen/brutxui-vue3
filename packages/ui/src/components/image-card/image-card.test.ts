import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import ImageCard from './ImageCard.vue'
import { imageCardVariants, imageCardImageVariants, imageCardFooterVariants } from './image-card-variants'

describe('ImageCard', () => {
    const baseProps = {
        src: 'https://example.com/photo.jpg',
        alt: '示例照片',
    }

    beforeEach(() => {
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('底栏跟随插槽增减，忽略纯空白与注释', async () => {
        const caption = ref(false)
        const wrapper = mount({
            setup: () => () => h(ImageCard, baseProps, caption.value ? { default: () => '营地' } : {}),
        })
        expect(wrapper.find('figcaption').exists()).toBe(false)
        caption.value = true
        await nextTick()
        expect(wrapper.get('figcaption').text()).toBe('营地')
        caption.value = false
        await nextTick()
        expect(wrapper.find('figcaption').exists()).toBe(false)
        const blank = mount(ImageCard, {
            props: { ...baseProps, title: '  ', description: '  ' },
            slots: { default: ' <!-- 图注 --> ' },
        })
        expect(blank.find('figcaption').exists()).toBe(false)
    })

    it('更换图片后只接受当前节点的加载结果，失败后保留宽高比和说明', async () => {
        const wrapper = mount(ImageCard, { props: { ...baseProps, title: '海边', aspect: 'video' } })
        const first = wrapper.get('img')
        expect(first.attributes('loading')).toBe('lazy')
        await wrapper.setProps({ src: '/coast.webp' })
        const current = wrapper.get('img')
        expect(current.element).not.toBe(first.element)
        await first.trigger('error')
        expect(wrapper.get('img').element).toBe(current.element)
        await current.trigger('error')
        expect(wrapper.find('img').exists()).toBe(false)
        const feedback = wrapper.get('[data-state="error"]')
        expect(feedback.attributes('aria-label')).toContain(baseProps.alt)
        expect(feedback.element.parentElement?.classList.contains('aspect-video')).toBe(true)
        expect(wrapper.get('figcaption').text()).toBe('海边')
        await wrapper.setProps({ src: '/station.webp' })
        await wrapper.get('img').trigger('load')
        expect(wrapper.get('img').attributes('src')).toBe('/station.webp')
        expect(wrapper.find('[data-state="error"]').exists()).toBe(false)
    })

    it('空地址直接显示占位，纯装饰图的反馈跳过辅助朗读', () => {
        const wrapper = mount(ImageCard, { props: { src: '  ' } })
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.get('[data-state="error"]').element.closest('[aria-hidden="true"]')).not.toBeNull()
    })

    it('渲染 img 元素并透传 src 与 alt', () => {
        const wrapper = mount(ImageCard, { props: baseProps })
        const img = wrapper.find('img')
        expect(img.exists()).toBe(true)
        expect(img.attributes('src')).toBe(baseProps.src)
        expect(img.attributes('alt')).toBe(baseProps.alt)
    })

    it('无 title/description/插槽时不渲染底栏', () => {
        const wrapper = mount(ImageCard, { props: baseProps })
        expect(wrapper.find('figcaption').exists()).toBe(false)
    })

    it('title 与 description 渲染于 figcaption 底栏', () => {
        const wrapper = mount(ImageCard, {
            props: { ...baseProps, title: 'ARCHIVE_01', description: '拍立得档案卡片' },
        })
        const caption = wrapper.find('figcaption')
        expect(caption.text()).toContain('ARCHIVE_01')
        expect(caption.text()).toContain('拍立得档案卡片')
    })

    it('默认插槽覆盖默认底栏内容', () => {
        const wrapper = mount(ImageCard, {
            props: { ...baseProps, title: '会被覆盖' },
            slots: { default: '<b>CUSTOM</b>' },
        })
        expect(wrapper.find('figcaption').text()).toContain('CUSTOM')
        expect(wrapper.text()).not.toContain('会被覆盖')
    })

    it.each(['4/3', 'video', 'square'] as const)('aspect=%s 应用对应图片区类', (aspect) => {
        const wrapper = mount(ImageCard, { props: { ...baseProps, aspect } })
        expect(wrapper.find('img').classes()).toContain(
            imageCardImageVariants({ aspect }).split(' ').find(c => c.startsWith('aspect-'))!,
        )
    })

    it('图片区与底栏之间为实体粗黑线隔断（border-t-3 border-brutal）', () => {
        const wrapper = mount(ImageCard, {
            props: { ...baseProps, title: 'T' },
        })
        const footerClass = wrapper.find('figcaption').classes()
        expect(footerClass).toContain('border-t-3')
        expect(footerClass).toContain('border-brutal')
    })

    it.each(['secondary', 'accent', 'destructive', 'info'] as const)(
        'accent=%s 底栏应用对应主题色族',
        (accent) => {
            const wrapper = mount(ImageCard, { props: { ...baseProps, accent, title: 'T' } })
            const expectedBg = imageCardFooterVariants({ accent })
                .split(' ')
                .find(c => c.startsWith('bg-brutal-') && !c.includes('-foreground'))
            expect(wrapper.find('figcaption').classes()).toContain(expectedBg!)
        },
    )

    it('前景色引用 *-foreground 令牌族，无硬编码色值字面量', () => {
        for (const accent of ['primary', 'secondary', 'accent', 'destructive', 'success', 'info', 'muted'] as const) {
            expect(imageCardFooterVariants({ accent })).toMatch(/text-brutal-[a-z]+-foreground/)
        }
    })

    it('根容器承载实体边框、硬阴影与悬浮上浮', () => {
        const classes = imageCardVariants()
        expect(classes).toContain('border-3')
        expect(classes).toContain('shadow-brutal')
        expect(classes).toContain('hover:-translate-y-0.5')
    })

    it('支持自定义 class 合并', () => {
        const wrapper = mount(ImageCard, { props: { ...baseProps, class: 'custom-class' } })
        expect(wrapper.classes()).toContain('custom-class')
    })
})
