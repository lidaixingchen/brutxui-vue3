import { mount, flushPromises } from '@vue/test-utils'
import { onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { AvatarRoot } from 'reka-ui'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import Avatar from './Avatar.vue'
import AvatarImage from './AvatarImage.vue'
import AvatarFallback from './AvatarFallback.vue'

const FALLBACK_DELAY_MS = 300

const AvatarWithImage = defineComponent({
    components: { Avatar, AvatarImage },
    props: { src: { type: String, default: '' }, alt: { type: String, default: '' }, imageClass: { type: String, default: '' } },
    template: `
        <Avatar>
            <AvatarImage :src="src" :alt="alt" :class="imageClass" />
        </Avatar>
    `,
})

const AvatarWithImageAndFallback = defineComponent({
    components: { Avatar, AvatarImage, AvatarFallback },
    props: { src: { type: String, default: '' } },
    template: `
        <Avatar>
            <AvatarImage :src="src" alt="avatar" />
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
    `,
})

const AvatarWithFallback = defineComponent({
    components: { Avatar, AvatarFallback },
    props: {
        fallbackClass: { type: String, default: '' },
        variant: { type: String, default: 'default' },
    },
    template: `
        <Avatar :variant="variant">
            <AvatarFallback :class="fallbackClass">JD</AvatarFallback>
        </Avatar>
    `,
})

// reka AvatarFallback 依赖 AvatarRoot context（缺失即抛错，见 createContext），
// 单独 mount 时必须 stub，才能触达 AvatarFallback.vue 自身的 inject 兜底分支。
const AvatarFallbackStub = defineComponent({
    name: 'AvatarFallbackStub',
    props: { class: { type: String, default: undefined }, delayMs: { type: Number, default: undefined } },
    setup(props, { slots }) {
        return () => h('div', { 'data-testid': 'fallback-stub', class: props.class, 'data-delay-ms': props.delayMs }, slots.default?.())
    },
})

describe('Avatar', () => {
    it('renders with default size and shape', () => {
        const wrapper = mount(Avatar)
        const root = wrapper.findComponent(AvatarRoot)
        expect(root.classes()).toContain('h-10')
        expect(root.classes()).toContain('w-10')
    })

    it('applies size classes', () => {
        const sizes = ['sm', 'default', 'lg', 'xl'] as const
        const expected = ['h-8 w-8', 'h-10 w-10', 'h-14 w-14', 'h-20 w-20']

        sizes.forEach((size, i) => {
            const wrapper = mount(Avatar, { props: { size } })
            const root = wrapper.findComponent(AvatarRoot)
            const classes = root.classes()
            expected[i].split(' ').forEach((cls) => {
                expect(classes).toContain(cls)
            })
        })
    })

    it('applies shape classes', () => {
        const squareWrapper = mount(Avatar, { props: { shape: 'square' } })
        expect(squareWrapper.findComponent(AvatarRoot).classes()).not.toContain('rounded-brutal')

        const roundedWrapper = mount(Avatar, { props: { shape: 'rounded' } })
        expect(roundedWrapper.findComponent(AvatarRoot).classes()).toContain('rounded-brutal')
    })

    it('renders slot content', () => {
        const wrapper = mount(Avatar, {
            slots: { default: '<span>AB</span>' },
        })
        expect(wrapper.text()).toBe('AB')
    })

    it('applies custom class to AvatarRoot', () => {
        const wrapper = mount(Avatar, { props: { class: 'my-avatar' } })
        expect(wrapper.findComponent(AvatarRoot).classes()).toContain('my-avatar')
    })

    it('applies default variant background', () => {
        const wrapper = mount(Avatar)
        expect(wrapper.findComponent(AvatarRoot).classes()).toContain('bg-brutal-muted/20')
    })

    it('applies primary variant background', () => {
        const wrapper = mount(Avatar, { props: { variant: 'primary' } })
        expect(wrapper.findComponent(AvatarRoot).classes()).toContain('bg-brutal-primary/20')
    })

    it('applies secondary variant background', () => {
        const wrapper = mount(Avatar, { props: { variant: 'secondary' } })
        expect(wrapper.findComponent(AvatarRoot).classes()).toContain('bg-brutal-secondary/20')
    })

    it('applies accent variant background', () => {
        const wrapper = mount(Avatar, { props: { variant: 'accent' } })
        expect(wrapper.findComponent(AvatarRoot).classes()).toContain('bg-brutal-accent/20')
    })

    it('does not render status indicator by default', () => {
        const wrapper = mount(Avatar)
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.exists()).toBe(false)
    })

    it('renders online status indicator', () => {
        const wrapper = mount(Avatar, { props: { status: 'online' } })
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.exists()).toBe(true)
        expect(statusDot.classes()).toContain('bg-brutal-success')
    })

    it('renders offline status indicator', () => {
        const wrapper = mount(Avatar, { props: { status: 'offline' } })
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.exists()).toBe(true)
        expect(statusDot.classes()).toContain('bg-brutal-muted')
    })

    it('renders busy status indicator', () => {
        const wrapper = mount(Avatar, { props: { status: 'busy' } })
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.exists()).toBe(true)
        expect(statusDot.classes()).toContain('bg-brutal-destructive')
    })

    it('status indicator is outside AvatarRoot to avoid clipping', () => {
        const wrapper = mount(Avatar, { props: { status: 'online' } })
        const root = wrapper.findComponent(AvatarRoot)
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(root.element.contains(statusDot.element)).toBe(false)
    })

    it('status indicator has role and sr-only label for accessibility', () => {
        const wrapper = mount(Avatar, { props: { status: 'busy' } })
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.attributes('role')).toBe('status')
        expect(statusDot.find('.sr-only').text()).toBe('忙碌')
    })

    it('status indicator sr-only label is localized for online', () => {
        const wrapper = mount(Avatar, { props: { status: 'online' } })
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.find('.sr-only').text()).toBe('在线')
    })

    it('status indicator sr-only label is localized for offline', () => {
        const wrapper = mount(Avatar, { props: { status: 'offline' } })
        const statusDot = wrapper.find('.absolute.rounded-full')
        expect(statusDot.find('.sr-only').text()).toBe('离线')
    })

    it('updates status label when status changes', async () => {
        const wrapper = mount(Avatar, { props: { status: 'online' } })
        expect(wrapper.find('.sr-only').text()).toBe('在线')

        await wrapper.setProps({ status: 'busy' })
        expect(wrapper.find('.sr-only').text()).toBe('忙碌')
    })

    it('localizes status label via injected locale', () => {
        const wrapper = mount(Avatar, {
            props: { status: 'busy' },
            global: { provide: { [LOCALE_INJECTION_KEY]: en } },
        })
        expect(wrapper.find('.sr-only').text()).toBe('Busy')
    })
})

describe('AvatarImage', () => {
    it('空替代文本的头像作为装饰图片，提供名字后恢复图像语义', async () => {
        const wrapper = mount(AvatarWithImage, { props: { src: '/portrait.jpg' } })
        expect(wrapper.get('img').attributes('role')).toBe('presentation')
        await wrapper.setProps({ alt: '林青' })
        expect(wrapper.get('img').attributes('role')).toBe('img')
    })

    it('renders within Avatar context with src and alt props', () => {
        const wrapper = mount(AvatarWithImage, {
            props: { src: '/photo.jpg', alt: 'User photo' },
        })
        const img = wrapper.find('img')
        expect(img.exists()).toBe(true)
        expect(img.attributes('src')).toBe('/photo.jpg')
        expect(img.attributes('alt')).toBe('User photo')
    })

    it('applies custom class within Avatar context', () => {
        const wrapper = mount(AvatarWithImage, {
            props: { src: '/photo.jpg', imageClass: 'my-image' },
        })
        const img = wrapper.find('img')
        expect(img.classes()).toContain('my-image')
    })

    it('清空地址后即使原请求完成也保持回退内容可见', async () => {
        const requests: EventTarget[] = []
        class PendingImage extends EventTarget {
            constructor() {
                super()
                requests.push(this)
            }
        }
        vi.stubGlobal('Image', PendingImage)
        onTestFinished(() => { vi.unstubAllGlobals() })
        const wrapper = mount(AvatarWithImageAndFallback, {
            attachTo: document.body,
            props: { src: '/profile.jpg' },
        })
        onTestFinished(() => wrapper.unmount())
        const [pending] = requests
        await wrapper.setProps({ src: '' })
        pending!.dispatchEvent(new Event('load'))
        await flushPromises()
        expect(wrapper.text()).toContain('JD')
        expect(wrapper.get('img').isVisible()).toBe(false)
    })

    it('清空图片地址后隐藏图片并显示回退内容', async () => {
        const wrapper = mount(AvatarWithImageAndFallback, {
            props: { src: '/photo.jpg' },
        })
        expect(wrapper.find('img').exists()).toBe(true)

        await wrapper.setProps({ src: '' })
        await flushPromises()

        expect(wrapper.find('img').exists()).toBe(true)
        expect(wrapper.text()).toContain('JD')
    })
})

describe('AvatarFallback', () => {
    it('keeps decorative initials hidden from the accessible name', () => {
        const wrapper = mount(Avatar, {
            slots: { default: () => h(AvatarFallback, { 'aria-hidden': true }, () => 'JD') },
        })
        expect(wrapper.get('[aria-hidden="true"]').text()).toBe('JD')
    })

    it('零延迟与移除延迟时立即显示，切换为正延迟时重新计时', async () => {
        const delayMs = ref<number | undefined>(0)
        const wrapper = mount(Avatar, {
            slots: { default: () => h(AvatarFallback, { delayMs: delayMs.value }, () => '林') },
        })
        expect(wrapper.text()).toBe('林')
        delayMs.value = FALLBACK_DELAY_MS
        await nextTick()
        expect(wrapper.text()).toBe('')
        delayMs.value = undefined
        await nextTick()
        expect(wrapper.text()).toBe('林')
        wrapper.unmount()
    })

    it('renders slot content within Avatar context', () => {
        const wrapper = mount(AvatarWithFallback)
        expect(wrapper.text()).toBe('JD')
    })

    it('applies custom class within Avatar context', () => {
        const wrapper = mount(AvatarWithFallback, {
            props: { fallbackClass: 'my-fallback' },
        })
        const fallback = wrapper.find('.font-bold')
        expect(fallback.classes()).toContain('my-fallback')
    })

    it('applies default variant fallback background', () => {
        const wrapper = mount(AvatarWithFallback)
        const fallback = wrapper.find('.font-bold')
        expect(fallback.classes()).toContain('bg-brutal-muted')
        expect(fallback.classes()).toContain('text-brutal-muted-foreground')
    })

    it('applies secondary variant fallback background', () => {
        const wrapper = mount(AvatarWithFallback, {
            props: { variant: 'secondary' },
        })
        const fallback = wrapper.find('.font-bold')
        expect(fallback.classes()).toContain('bg-brutal-secondary')
        expect(fallback.classes()).toContain('text-brutal-secondary-foreground')
    })

    it('applies accent variant fallback background', () => {
        const wrapper = mount(AvatarWithFallback, {
            props: { variant: 'accent' },
        })
        const fallback = wrapper.find('.font-bold')
        expect(fallback.classes()).toContain('bg-brutal-accent')
        expect(fallback.classes()).toContain('text-brutal-accent-foreground')
    })

    it('renders default variant when used outside Avatar (inject fallback)', () => {
        const wrapper = mount(AvatarFallback, {
            slots: { default: 'JD' },
            global: { stubs: { AvatarFallback: AvatarFallbackStub } },
        })
        const fallback = wrapper.find('[data-testid="fallback-stub"]')
        expect(fallback.exists()).toBe(true)
        expect(fallback.classes()).toContain('bg-brutal-muted')
        expect(fallback.classes()).toContain('text-brutal-muted-foreground')
    })

    it('forwards delayMs to reka fallback', () => {
        const wrapper = mount(AvatarFallback, {
            props: { delayMs: FALLBACK_DELAY_MS },
            global: { stubs: { AvatarFallback: AvatarFallbackStub } },
        })
        const fallback = wrapper.find('[data-testid="fallback-stub"]')
        expect(fallback.attributes('data-delay-ms')).toBe(String(FALLBACK_DELAY_MS))
    })

    it('custom class overrides variant background via cn merge', () => {
        const wrapper = mount(AvatarWithFallback, {
            props: { fallbackClass: 'bg-red-500' },
        })
        const fallback = wrapper.find('.font-bold')
        expect(fallback.classes()).toContain('bg-red-500')
        expect(fallback.classes()).not.toContain('bg-brutal-muted')
    })
})

describe('Avatar 工牌吊孔', () => {
    it('lanyard=true 渲染顶部圆环挂孔（纯装饰 aria-hidden）', () => {
        const wrapper = mount(Avatar, { props: { lanyard: true } })
        const hole = wrapper.find('span[aria-hidden="true"]')
        expect(hole.exists()).toBe(true)
        expect(hole.classes()).toContain('rounded-full')
    })

    it('默认不渲染吊孔', () => {
        const wrapper = mount(Avatar)
        expect(wrapper.find('.rounded-full.border-3').exists()).toBe(false)
    })
})
