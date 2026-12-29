import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Avatar from './Avatar.vue'
import AvatarFallback from './AvatarFallback.vue'
import AvatarImage from './AvatarImage.vue'
import '../../../dist/styles.css'

const PORTRAIT = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2264%22 height=%2264%22/%3E'
const BROKEN_PORTRAIT = 'data:image/png;base64,'
const NAME = '林青'

it('移除已加载的图片、换图失败和清空地址后均能显示回退姓名', async () => {
    const visible = ref(true)
    const src = ref(PORTRAIT)
    const fixture = mount(defineComponent({
        setup: () => () => h(Avatar, null, () => [
            visible.value && h(AvatarImage, { src: src.value, alt: NAME }),
            h(AvatarFallback, { delayMs: 0 }, () => NAME),
        ]),
    }))
    onTestFinished(fixture.unmount)
    const showingImage = () => fixture.element.querySelector('img')?.checkVisibility() ?? false
    const fallback = () => fixture.element.textContent
    await expect.poll(showingImage).toBe(true)
    expect(fallback()).toBe('')
    visible.value = false
    await nextTick()
    expect(fallback()).toBe(NAME)
    visible.value = true
    await expect.poll(showingImage).toBe(true)
    src.value = BROKEN_PORTRAIT
    await expect.poll(fallback).toBe(NAME)
    expect(showingImage()).toBe(false)
    src.value = PORTRAIT
    await expect.poll(showingImage).toBe(true)
    src.value = ''
    await expect.poll(fallback).toBe(NAME)
    expect(showingImage()).toBe(false)
})

const AVATAR_SIZES = ['sm', 'default', 'lg', 'xl'] as const
const TEXT_SPACING = { letterSpacing: '0.12em', wordSpacing: '0.16em', lineHeight: '1.5' }
const INITIALS = [
    { label: NAME, style: TEXT_SPACING },
    { label: 'WW', style: TEXT_SPACING },
    { label: NAME, style: { ...TEXT_SPACING, letterSpacing: '0.2em' } },
]
const SUBPIXEL_TOLERANCE = 1

function expectSeparate(text: DOMRect, badge: DOMRect) {
    const width = Math.min(text.right, badge.right) - Math.max(text.left, badge.left)
    const height = Math.min(text.bottom, badge.bottom) - Math.max(text.top, badge.top)
    expect(Math.min(width, height)).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE)
}

it.each(['ltr', 'rtl'])('所有尺寸的双字姓名在 %s 和放宽字距下避开挂孔和状态图标', (dir) => {
    const fixture = mount(defineComponent({
        setup: () => () => h('section', { dir }, AVATAR_SIZES.flatMap(size => INITIALS.map(({ label, style }) =>
            h(Avatar, { size, status: 'busy', lanyard: true }, () =>
                h(AvatarFallback, { class: 'initials', style }, () => label)),
        ))),
    }))
    onTestFinished(fixture.unmount)
    const initials = fixture.element.querySelectorAll<HTMLElement>('.initials')
    expect(initials).toHaveLength(AVATAR_SIZES.length * INITIALS.length)
    for (const label of initials) {
        const frame = label.parentElement!.parentElement!
        const bounds = label.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(label)
        const text = range.getBoundingClientRect()
        expect(text.width).toBeGreaterThan(0)
        expect(text.left).toBeGreaterThanOrEqual(bounds.left - SUBPIXEL_TOLERANCE)
        expect(text.right).toBeLessThanOrEqual(bounds.right + SUBPIXEL_TOLERANCE)
        expect(text.top).toBeGreaterThanOrEqual(bounds.top - SUBPIXEL_TOLERANCE)
        expect(text.bottom).toBeLessThanOrEqual(bounds.bottom + SUBPIXEL_TOLERANCE)
        expectSeparate(text, frame.querySelector('[role="status"]')!.getBoundingClientRect())
        expectSeparate(text, frame.querySelector(':scope > [aria-hidden="true"]')!.getBoundingClientRect())
    }
})
