import { expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useCarousel } from '@/composables/useCarousel'
import { mount } from '@/test/browser-mount'

test('autoplay follows the document containing the carousel viewport', async () => {
    const autoplayDelay = 150
    const iframe = document.body.appendChild(document.createElement('iframe'))
    const ownerDocument = iframe.contentDocument!
    const host = ownerDocument.body.appendChild(ownerDocument.createElement('div'))
    const visibility = vi.spyOn(ownerDocument, 'visibilityState', 'get').mockReturnValue('hidden')
    const onAutoplayChange = vi.fn()
    let carousel: ReturnType<typeof useCarousel> | undefined

    const wrapper = mount(defineComponent({
        setup() {
            const controls = useCarousel({ autoplay: true, autoplayDelay, onAutoplayChange, prefersReducedMotion: ref(false) })
            carousel = controls
            return () => h('div', { ref: controls.emblaRef, style: { overflow: 'hidden' } }, [
                h('div', { style: { display: 'flex' } }, ['甲', '乙'].map(label =>
                    h('div', { style: { flex: '0 0 100%' } }, label),
                )),
            ])
        },
    }), { attachTo: host })

    try {
        await nextTick()
        expect(carousel?.emblaRef.value?.ownerDocument).toBe(ownerDocument)
        expect(carousel?.scrollSnaps.value).toHaveLength(2)
        expect(onAutoplayChange).not.toHaveBeenCalled()

        visibility.mockReturnValue('visible')
        document.dispatchEvent(new Event('visibilitychange'))
        expect(onAutoplayChange).not.toHaveBeenCalled()

        ownerDocument.dispatchEvent(new Event('visibilitychange'))
        expect(onAutoplayChange).toHaveBeenLastCalledWith(true)
        await expect.poll(() => carousel?.selectedIndex.value).toBe(1)
    } finally {
        wrapper.unmount()
        visibility.mockRestore()
        iframe.remove()
    }
})
