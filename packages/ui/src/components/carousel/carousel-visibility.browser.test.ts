import { expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useCarousel } from '@/composables/useCarousel'
import { mount } from '@/test/browser-mount'

test('重新允许动态效果后恢复轮播过渡，切回减少动态效果时立即对齐当前页', async () => {
    const reduced = ref(true)
    const labels = ['第一项', '第二项', '第三项']
    let carousel: ReturnType<typeof useCarousel>
    const wrapper = mount(defineComponent({
        setup() {
            const controls = useCarousel({ prefersReducedMotion: reduced })
            carousel = controls
            return () => h('div', { ref: controls.emblaRef, style: { overflow: 'hidden' } }, [
                h('div', { style: { display: 'flex' } }, labels.map(label =>
                    h('div', { style: { flex: '0 0 100%' } }, label),
                )),
            ])
        },
    }))
    try {
        await expect.poll(() => carousel.scrollSnaps.value.length).toBe(labels.length)
        const viewport = wrapper.element
        const distance = (index: number) => Math.abs(viewport.firstElementChild!.children[index]!.getBoundingClientRect().left
            - viewport.getBoundingClientRect().left)
        carousel!.scrollNext()
        expect(distance(1)).toBeLessThan(1)
        reduced.value = false
        await nextTick()
        carousel!.scrollPrev()
        expect(distance(0)).toBeGreaterThan(0)
        await expect.poll(() => distance(0)).toBeLessThan(1)
        carousel!.scrollTo(labels.length - 1)
        expect(distance(labels.length - 1)).toBeGreaterThan(0)
        reduced.value = true
        await nextTick()
        expect(distance(labels.length - 1)).toBeLessThan(1)
        carousel!.scrollTo(0)
        expect(distance(0)).toBeLessThan(1)
    } finally {
        wrapper.unmount()
    }
})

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
