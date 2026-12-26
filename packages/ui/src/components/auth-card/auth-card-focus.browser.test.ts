import { afterEach, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { createApp, type App } from 'vue'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { zhCN } from '@/locales/zh-CN'
import AuthCard from './AuthCard.vue'
import '../../../dist/styles.css'

let host: HTMLDivElement | undefined
let app: App | undefined

afterEach(() => {
    app?.unmount()
    host?.remove()
})

it('卡片有足够宽度时注册按钮与引导文案保持同行', async () => {
    host = document.createElement('div')
    document.body.appendChild(host)
    app = createApp(AuthCard)
    app.mount(host)
    await document.fonts.ready
    const register = page.getByRole('button', { name: zhCN.authCard.register }).element()
    const text = document.createRange()
    text.selectNodeContents(register.parentElement!.firstChild!)
    const prompt = text.getBoundingClientRect()
    const button = register.getBoundingClientRect()
    expect(prompt.width).toBeGreaterThan(0)
    expect(prompt.top).toBeGreaterThanOrEqual(button.top)
    expect(prompt.bottom).toBeLessThanOrEqual(button.bottom)
})

it('focuses the first invalid input and associates its custom error on real submission', async () => {
    const onLoginSubmit = vi.fn()
    host = document.createElement('div')
    document.body.appendChild(host)
    app = createApp(AuthCard, { onLoginSubmit })
    app.provide(LOCALE_INJECTION_KEY, en)
    app.mount(host)

    const email = page.getByRole('textbox', { name: en.authCard.email })
    const password = page.getByLabelText(en.authCard.password, { exact: true })
    const submit = page.getByRole('button', { name: en.authCard.signIn, exact: true })

    await password.fill('secure-password')
    for (const address of ['invalid-email', 'a@-example.com']) {
        await email.fill(address)
        await submit.click()
        await expect.element(email).toHaveFocus()
        await expect.element(email).toHaveAccessibleDescription(en.authCard.invalidEmail)
        expect(onLoginSubmit).not.toHaveBeenCalled()
    }

    await email.fill('person@example.com')
    await password.clear()
    await submit.click()
    await expect.element(password).toHaveFocus()
    await expect.element(password).toHaveAccessibleDescription(en.authCard.passwordRequired)
    expect(onLoginSubmit).not.toHaveBeenCalled()
})
