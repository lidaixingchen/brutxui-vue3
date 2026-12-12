import { afterEach, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import CookieConsent from './CookieConsent.vue'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => wrapper?.unmount())

it.each(['接受', '拒绝'])('选择%s后，仍在退场的横幅不会接收反向 Tab', async (choice) => {
    const open = ref(true)
    wrapper = mount({
        render: () => h('div', [
            h('style', '.test-cookie-consent { transition: opacity 1s; } .test-cookie-consent.opacity-0 { opacity: 0; }'),
            h('button', { type: 'button', class: 'test-before-banner' }, '上一个控件'),
            h(CookieConsent, {
                class: 'test-cookie-consent',
                modelValue: open.value,
                'onUpdate:modelValue': (value: boolean) => { open.value = value },
            }),
            h('button', { type: 'button', class: 'test-after-banner' }, '下一个控件'),
        ]),
    })

    const banner = wrapper.element.querySelector<HTMLElement>('[role="region"]')!
    Array.from(banner.querySelectorAll('button')).find(button => button.textContent?.trim() === choice)!.click()
    await nextTick()

    expect(banner.isConnected).toBe(true)
    const after = wrapper.element.querySelector<HTMLButtonElement>('.test-after-banner')!
    const before = wrapper.element.querySelector<HTMLButtonElement>('.test-before-banner')!
    after.focus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(before)

    open.value = true
    await nextTick()
    const reopened = wrapper.element.querySelector<HTMLElement>('[role="region"]')!
    const firstChoice = reopened.querySelector('button')
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(firstChoice)
})
