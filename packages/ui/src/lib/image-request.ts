import { computed, onMounted, readonly, ref, watch, type Ref } from 'vue'

type ImageSourceKind = 'primary' | 'fallback'

interface ImageSource {
    src: string
    url: string
}

interface ImageRequest {
    source: ImageSource
    kind: ImageSourceKind
    key: symbol
    status: 'loading' | 'loaded' | 'error'
    reportLoad: boolean
}

interface ImageRequestOptions {
    fallback?: () => string | undefined
    enabled?: () => boolean
    owner?: () => Document | undefined
    onLoad?: (event: Event) => void
    onError?: (event: Event) => void
}

/** 图片节点与一次加载请求绑定。复用同一资源时保留加载结果，换源时隔离旧节点的延迟事件。 */
export function useImageRequest(
    imageRef: Readonly<Ref<HTMLImageElement | null>>,
    src: () => string | undefined,
    options: ImageRequestOptions = {},
) {
    const readFallback = () => options.fallback?.()?.trim() || ''
    const readSource = () => src()?.trim() || readFallback()
    const canLoad = computed(() => options.enabled?.() ?? true)
    const initialSource = readSource()
    const request = ref<ImageRequest>({
        source: { src: initialSource, url: initialSource },
        kind: 'primary',
        key: Symbol(),
        status: 'loading',
        reportLoad: true,
    })
    let primaryUrl: string | undefined
    let attachedRequest: { image: HTMLImageElement; key: symbol } | undefined

    const hasError = computed(() => !request.value.source.src || request.value.status === 'error')
    const isLoading = computed(() => !hasError.value && (!canLoad.value || request.value.status === 'loading'))

    const resolveSource = (src: string, owner = imageRef.value?.ownerDocument ?? options.owner?.()): ImageSource => {
        if (!owner || !src) return { src, url: src }
        try {
            return { src, url: new URL(src, owner.baseURI).href }
        } catch {
            return { src, url: src }
        }
    }

    const selectSource = (source: ImageSource, kind: ImageSourceKind, remount = false) => {
        const current = request.value
        const sameSource = current.source.url === source.url
        if (sameSource && !remount) {
            current.kind = kind
            return
        }
        request.value = {
            source,
            kind,
            key: Symbol(),
            status: 'loading',
            // 原地址重新挂载时继续处理新元素的结果，同一资源成功时沿用已发出的 load。
            reportLoad: !sameSource || current.status !== 'loaded',
        }
    }

    const getFallbackSource = (): ImageSource | undefined => {
        const src = readFallback()
        if (!src) return
        const candidate = resolveSource(src)
        return candidate.url !== primaryUrl ? candidate : undefined
    }

    const updateSource = (srcChanged: boolean, remount = false) => {
        if (srcChanged || remount) {
            const primary = resolveSource(readSource())
            if (primary.url !== primaryUrl || (remount && request.value.kind === 'primary')) {
                primaryUrl = primary.url
                selectSource(primary, 'primary', remount)
            }
        }

        if (request.value.kind === 'fallback' || hasError.value) {
            const fallback = getFallbackSource()
            if (fallback) {
                selectSource(fallback, 'fallback', remount)
            } else if (request.value.kind === 'fallback') {
                const primary = resolveSource(readSource())
                primaryUrl = primary.url
                selectSource(primary, 'primary', remount)
            }
        }
    }

    watch(
        [readSource, readFallback],
        ([src], [previousSrc]) => updateSource(src !== previousSrc)
    )

    watch(canLoad, (available) => {
        if (available && !hasError.value) updateSource(false, true)
    })

    const isPendingRequestEvent = (event: Event) =>
        attachedRequest?.key === request.value.key && event.currentTarget === attachedRequest.image
        && request.value.status === 'loading'

    const handleLoad = (e: Event) => {
        if (!isPendingRequestEvent(e)) return
        request.value.status = 'loaded'
        if (request.value.reportLoad) options.onLoad?.(e)
    }

    const handleError = (e: Event) => {
        if (!isPendingRequestEvent(e)) return

        if (request.value.kind === 'primary') {
            const fallback = getFallbackSource()
            if (fallback) {
                selectSource(fallback, 'fallback')
                return
            }
        }

        request.value.status = 'error'
        options.onError?.(e)
    }

    // <base> 可以在请求发出后变化，保留该元素开始加载时的地址用于后续比较。
    const recordRequestSource = (image: HTMLImageElement) => {
        const current = request.value
        if (attachedRequest?.image === image || image.getAttribute('src') !== current.source.src) return
        attachedRequest = { image, key: current.key }
        current.source.url = image.currentSrc || resolveSource(current.source.src, image.ownerDocument).url
        if (current.kind === 'primary') primaryUrl = current.source.url
    }

    watch(imageRef, (image) => {
        if (image) recordRequestSource(image)
        else attachedRequest = undefined
    }, { flush: 'post' })

    onMounted(() => {
        const image = imageRef.value
        if (image) {
            recordRequestSource(image)
            if (image.complete && request.value.status === 'loading') {
                image.dispatchEvent(new Event(image.naturalWidth > 0 ? 'load' : 'error'))
            }
        }
    })

    const imageAttrs = computed(() => canLoad.value && !hasError.value
        ? {
            key: request.value.key,
            src: request.value.source.src,
            onLoad: handleLoad,
            onError: handleError,
        }
        : undefined)

    return {
        imageAttrs: readonly(imageAttrs),
        hasError: readonly(hasError),
        isLoading: readonly(isLoading),
        currentSrc: readonly(computed(() => request.value.source.src)),
    }
}
