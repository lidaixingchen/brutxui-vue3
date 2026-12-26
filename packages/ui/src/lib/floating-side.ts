import { computed, onBeforeUnmount, shallowRef, watch, type Ref } from 'vue'
import type { PopoverContentProps } from 'reka-ui'
import { cancelAnimationFrame, requestAnimationFrame } from './env'

export type FloatingPosition = Pick<PopoverContentProps, 'side' | 'sideFlip' | 'avoidCollisions' | 'prioritizePosition'>

const AVAILABLE_WIDTH = '--reka-popper-available-width'

export function useFloatingSide(
    position: () => FloatingPosition,
    open: Readonly<Ref<boolean>>,
    verticalSide: 'top' | 'bottom',
) {
    const vertical = shallowRef(false)
    const preferred = computed(() => position().side)
    const horizontal = computed(() => {
        const { side, sideFlip, avoidCollisions, prioritizePosition } = position()
        return (side === 'left' || side === 'right') && avoidCollisions !== false && sideFlip !== false && !prioritizePosition
    })
    const side = computed(() => vertical.value ? verticalSide : preferred.value ?? verticalSide)
    let frame: number | undefined

    function cancelMeasurement() {
        if (frame !== undefined) cancelAnimationFrame(frame)
        frame = undefined
    }

    function reset() {
        cancelMeasurement()
        vertical.value = false
    }

    watch([preferred, horizontal], () => {
        cancelMeasurement()
        // 先让原语应用新的避让参数，再恢复首选方向，避免两次异步定位互相覆盖。
        if (open.value && vertical.value) frame = requestAnimationFrame(reset)
    })
    watch(open, active => {
        if (active) reset()
        else cancelMeasurement()
    })
    onBeforeUnmount(cancelMeasurement)

    function measure(content: HTMLElement, positioner: HTMLElement) {
        if (!open.value || !horizontal.value || vertical.value) return
        cancelMeasurement()
        // 原语在同一次定位中依次更新方向和可用空间，下一帧读取最终选定的一侧。
        frame = requestAnimationFrame(() => {
            frame = undefined
            if (!content.isConnected || (content.dataset.side !== 'left' && content.dataset.side !== 'right')) return
            const available = Number.parseFloat(positioner.style.getPropertyValue(AVAILABLE_WIDTH))
            // 转向后可用宽度变为整行，当前方向保持到视口或偏好变化、面板重新打开。
            if (content.offsetWidth > Math.round(available)) vertical.value = true
        })
    }

    return { side, measure, reset }
}
