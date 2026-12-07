import { flushPromises, mount } from '@vue/test-utils'
import { DialogRoot } from 'reka-ui'
import { h } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import DialogContent from './DialogContent.vue'
import DialogDescription from './DialogDescription.vue'
import DialogTitle from './DialogTitle.vue'

const panelSelector = '[data-dialog-surface]'
let wrapper: ReturnType<typeof mount> | undefined

async function mountDialog(attrs: Record<string, unknown> = {}, modal = true) {
    wrapper = mount(DialogRoot, {
        props: { defaultOpen: true, modal },
        attachTo: document.body,
        slots: {
            default: () => h(DialogContent, attrs, () => [
                h(DialogTitle, () => 'Dialog title'),
                h(DialogDescription, () => 'Dialog description'),
            ]),
        },
    })

    await flushPromises()
    return document.body.querySelector<HTMLElement>(panelSelector)!
}

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('Dialog semantics', () => {
    it('renders a fixed backdrop through the real dialog wrapper', async () => {
        await mountDialog()

        const backdrop = document.body.querySelector('[data-dialog-backdrop]')!
        expect(backdrop.classList.contains('fixed')).toBe(true)
        expect(backdrop.classList.contains('inset-0')).toBe(true)
    })

    it('renders an accessible close button', async () => {
        const panel = await mountDialog()
        const button = panel.querySelector('button')!
        expect(button.querySelector('.sr-only')?.textContent).toBe('关闭')
    })

    it('omits the close button when requested', async () => {
        const panel = await mountDialog({ showCloseButton: false })
        expect(panel.querySelector('button')).toBeNull()
    })

    it.each([true, false])('sets aria-modal based on the root modal state (%s)', async modal => {
        const panel = await mountDialog({}, modal)
        expect(panel.getAttribute('role')).toBe('dialog')
        expect(panel.getAttribute('aria-modal')).toBe(modal ? 'true' : null)
    })

    it('passes caller-provided accessible attributes to the dialog surface', async () => {
        const callerLabelId = 'caller-dialog-label'
        const panel = await mountDialog({
            'aria-modal': 'false',
            'aria-labelledby': callerLabelId,
        })

        expect(panel.getAttribute('aria-modal')).toBe('false')
        expect(panel.getAttribute('aria-labelledby')).toBe(callerLabelId)
    })

    it('references the real dialog title and description by default', async () => {
        const panel = await mountDialog()
        expect(document.getElementById(panel.getAttribute('aria-labelledby')!)?.textContent).toBe('Dialog title')
        expect(document.getElementById(panel.getAttribute('aria-describedby')!)?.textContent).toBe('Dialog description')
    })
})
