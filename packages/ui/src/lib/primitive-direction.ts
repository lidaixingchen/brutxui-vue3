import { computed } from 'vue'
import { injectConfigProviderContext } from 'reka-ui'
import { useElementRtl } from './element-direction'

/** 原语会写入自身的 dir，从父容器读取页面方向以避免覆盖局部排版。 */
export function usePrimitiveDirection(
    getDirection: () => 'ltr' | 'rtl' | undefined,
    getParent: () => HTMLElement | null | undefined,
) {
    const provider = injectConfigProviderContext(null)
    const configured = computed(() => getDirection() ?? provider?.dir?.value)
    const rtl = useElementRtl(computed(() => configured.value ? null : getParent()))
    return computed(() => configured.value ?? (rtl.value ? 'rtl' : 'ltr'))
}
