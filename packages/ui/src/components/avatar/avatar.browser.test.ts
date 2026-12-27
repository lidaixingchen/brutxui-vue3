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
