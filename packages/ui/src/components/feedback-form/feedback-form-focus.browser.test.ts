import { afterEach, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createApp, h, ref, type App } from 'vue'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import FeedbackForm from './FeedbackForm.vue'

let host: HTMLDivElement | undefined
let app: App | undefined

afterEach(() => {
    app?.unmount()
    host?.remove()
})

it('moves focus to the next invalid field and to the confirmation action after a successful submit', async () => {
    const onSubmit = vi.fn()
    const success = ref(false)
    host = document.createElement('div')
    document.body.appendChild(host)
    app = createApp({ render: () => h(FeedbackForm, {
        success: success.value,
        onSubmit,
        onSuccessConfirm: () => { success.value = false },
    }) })
    app.provide(LOCALE_INJECTION_KEY, en)
    app.mount(host)

    const name = page.getByRole('textbox', { name: en.feedbackForm.nameLabel })
    const email = page.getByRole('textbox', { name: en.feedbackForm.emailLabel })
    const message = page.getByRole('textbox', { name: en.feedbackForm.messageLabel })
    const submit = page.getByRole('button', { name: en.feedbackForm.defaultSubmitText })

    await submit.click()
    await expect.element(name).toHaveFocus()
    await expect.element(name).toHaveAccessibleErrorMessage(en.feedbackForm.nameRequired)
    await expect.element(page.getByRole('alert')).not.toBeInTheDocument()
    await name.fill('Alice')
    await submit.click()
    await expect.element(email).toHaveFocus()
    await expect.element(email).toHaveAccessibleErrorMessage(en.feedbackForm.emailRequired)
    await email.fill('a@-example.com')
    await message.fill('Thanks!')
    await submit.click()
    await expect.element(email).toHaveFocus()
    await expect.element(email).toHaveAccessibleErrorMessage(en.feedbackForm.emailInvalid)
    expect(onSubmit).not.toHaveBeenCalled()

    await email.fill('\u00a0alice@example.com\u00a0')
    await message.clear()
    await submit.click()
    await expect.element(message).toHaveFocus()
    await expect.element(message).toHaveAccessibleErrorMessage(en.feedbackForm.messageRequired)
    expect(onSubmit).not.toHaveBeenCalled()

    await message.fill('Thanks!')
    await submit.click()
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ email: 'alice@example.com' }))
    success.value = true
    const confirm = page.getByRole('button', { name: en.feedbackForm.successConfirmText })
    await expect.element(confirm).toHaveFocus()
    await confirm.click()
    await expect.element(name).toHaveFocus()
    await expect.element(name).toHaveValue('')
})

it.each([false, true])('respects focus ownership while awaiting a response (left form: %s)', async (leftForm) => {
    const success = ref(false)
    const loading = ref(false)
    host = document.createElement('div')
    document.body.appendChild(host)
    app = createApp({ render: () => [
        h(FeedbackForm, { success: success.value, loading: loading.value, onSubmit: () => { loading.value = true } }),
        h('button', { type: 'button' }, 'Unrelated action'),
    ] })
    app.provide(LOCALE_INJECTION_KEY, en)
    app.mount(host)
    await page.getByRole('textbox', { name: en.feedbackForm.nameLabel }).fill('Alice')
    await page.getByRole('textbox', { name: en.feedbackForm.emailLabel }).fill('alice@example.com')
    await page.getByRole('textbox', { name: en.feedbackForm.messageLabel }).fill('Thanks!')
    await page.getByRole('button', { name: en.feedbackForm.defaultSubmitText }).click()
    await expect.element(page.getByRole('textbox', { name: en.feedbackForm.nameLabel })).toBeDisabled()

    const outside = page.getByRole('button', { name: 'Unrelated action' })
    if (leftForm) await outside.click()
    success.value = true
    loading.value = false

    const confirm = page.getByRole('button', { name: en.feedbackForm.successConfirmText })
    await expect.element(confirm).toBeVisible()
    await expect.element(leftForm ? outside : confirm).toHaveFocus()
})

it.each(['stay', 'pointer', 'keyboard'])('preserves retry access after a failed request (%s)', async (interaction) => {
    const loading = ref(false)
    const failed = ref(false)
    const onSubmit = vi.fn(() => {
        loading.value = true
        failed.value = false
    })
    host = document.createElement('div')
    document.body.appendChild(host)
    app = createApp({ render: () => [
        h(FeedbackForm, { loading: loading.value, onSubmit }, {
            footer: () => failed.value ? h('div', { role: 'alert' }, 'Please try again') : undefined,
        }),
        h('button', { type: 'button' }, 'Outside action'),
    ] })
    app.provide(LOCALE_INJECTION_KEY, en)
    app.mount(host)

    const name = page.getByRole('textbox', { name: en.feedbackForm.nameLabel })
    const email = page.getByRole('textbox', { name: en.feedbackForm.emailLabel })
    const message = page.getByRole('textbox', { name: en.feedbackForm.messageLabel })
    const submit = page.getByRole('button', { name: en.feedbackForm.defaultSubmitText })
    const outside = page.getByRole('button', { name: 'Outside action' })
    await name.fill('Alice')
    await email.fill('alice@example.com')
    await message.fill('Thanks!')
    await userEvent.tab()
    await expect.element(submit).toHaveFocus()
    await userEvent.keyboard('[Enter]')
    await expect.element(submit).toBeDisabled()
    if (interaction === 'pointer') await outside.click()
    if (interaction === 'keyboard') {
        await userEvent.tab()
        await expect.element(outside).toHaveFocus()
    }

    failed.value = true
    loading.value = false
    await expect.element(page.getByRole('alert')).toHaveTextContent('Please try again')
    await expect.element(name).toHaveValue('Alice')
    await expect.element(message).toHaveValue('Thanks!')
    await expect.element(interaction === 'stay' ? submit : outside).toHaveFocus()

    if (interaction === 'stay') {
        await userEvent.keyboard('[Enter]')
        expect(onSubmit).toHaveBeenCalledTimes(2)
        expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Alice', message: 'Thanks!' }))
    }
})
