<script setup lang="ts">
import { computed, nextTick, ref, toRef, watch, onMounted, onBeforeUnmount, type ComponentPublicInstance } from 'vue'
import {
    DialogPortal as DialogPortalPrimitive,
    DialogContent as DialogContentPrimitive,
    Primitive,
    injectDialogRootContext,
} from 'reka-ui'
import { X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { DIALOG_MIN_WIDTH_PX, DIALOG_MIN_HEIGHT_PX, DEFAULT_DIALOG_TRANSITION_MS } from '@/lib/defaults'
import DialogOverlay from './DialogOverlay.vue'
import { dialogContentVariants, dialogCloseVariants } from './dialog-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { useDialogGeometry, type ResizeCorner } from '@/composables/useDialogGeometry'
import { useModalOverlayLayer } from '@/lib/overlay-layer'

interface DialogEnhancedProps {
    draggable?: boolean
    dragHandle?: string | HTMLElement
    bounds?: 'parent' | 'viewport' | { top: number; left: number; right: number; bottom: number }
    initialPosition?: { x: number; y: number }
    resizable?: boolean
    minWidth?: number
    minHeight?: number
    maxWidth?: number
    maxHeight?: number
    aspectRatio?: number
    showCloseButton?: boolean
    forceMount?: boolean
    /** 真正全屏模式 */
    fullscreen?: boolean
    /** 关闭前钩子 */
    beforeClose?: () => boolean | Promise<boolean>
    /** 关闭后销毁内容 */
    destroyOnClose?: boolean
    /** 关闭后延迟销毁内容的时长（默认与关闭过渡时长一致） */
    destroyDelay?: number
    /** 自定义层级 */
    zIndex?: number
    class?: string
}

const props = withDefaults(defineProps<DialogEnhancedProps>(), {
    draggable: false,
    dragHandle: undefined,
    bounds: 'viewport',
    initialPosition: undefined,
    resizable: false,
    minWidth: DIALOG_MIN_WIDTH_PX,
    minHeight: DIALOG_MIN_HEIGHT_PX,
    maxWidth: undefined,
    maxHeight: undefined,
    aspectRatio: undefined,
    showCloseButton: true,
    forceMount: undefined,
    fullscreen: false,
    beforeClose: undefined,
    destroyOnClose: false,
    destroyDelay: DEFAULT_DIALOG_TRANSITION_MS,
    zIndex: undefined,
    class: undefined,
})

const emit = defineEmits<{
    'update:open': [value: boolean]
    open: []
    close: []
}>()

const { t } = useLocale()

const dialogContext = injectDialogRootContext(null)
const modalLayer = useModalOverlayLayer({ zIndex: toRef(() => props.zIndex) })
const deferredContentAttrs = computed(() => modalLayer.deferred.value
    ? { inert: true, role: 'dialog', 'data-state': dialogContext?.open.value ? 'open' : 'closed' }
    : {})

const {
    contentRef,
    contentStyle: composableContentStyle,
    onDragStart,
    onResizeStart,
} = useDialogGeometry(() => ({
    draggable: props.draggable,
    dragHandle: props.dragHandle,
    bounds: props.bounds,
    initialPosition: props.initialPosition,
    resizable: props.resizable,
    minWidth: props.minWidth,
    minHeight: props.minHeight,
    maxWidth: props.maxWidth,
    maxHeight: props.maxHeight,
    aspectRatio: props.aspectRatio,
}))

function setContentElement(element: Element | ComponentPublicInstance | null): void {
    contentRef.value = element instanceof HTMLElement ? element : null
    modalLayer.ref(element)
}

let pendingClose: symbol | undefined

watch(
    () => dialogContext?.open.value,
    () => { pendingClose = undefined },
    { flush: 'sync' },
)

async function handleClose(): Promise<void> {
    if (pendingClose || dialogContext?.open.value === false) return

    const request = Symbol()
    pendingClose = request
    try {
        if (props.beforeClose) {
            const result = await props.beforeClose()
            if (result === false) return
            // 等待受控 Root 接收校验期间父级提交的状态。
            await nextTick()
        }

        if (pendingClose !== request) return
        emit('close')
        dialogContext?.onOpenChange(false)
        emit('update:open', false)
        await nextTick()
    } catch (error) {
        console.error('[DialogEnhanced] beforeClose 执行失败:', error)
    } finally {
        if (pendingClose === request) pendingClose = undefined
    }
}

const contentClasses = computed(() =>
    cn(
        dialogContentVariants(),
        props.draggable && !props.fullscreen && 'cursor-move',
        // 触屏上若不加 touch-action: none，手指按下拖动会被浏览器判定为滚动手势，
        // 触发 pointercancel 打断 pointer 事件流（拖拽/缩放均依赖 pointer 事件）
        (props.draggable || props.resizable) && 'touch-none',
        props.resizable && 'overflow-hidden',
        props.class,
        props.resizable && composableContentStyle.value.width !== undefined && 'max-w-none',
        props.fullscreen && 'w-screen h-screen max-w-none max-h-none rounded-none inset-0'
    )
)

const closeClasses = cn(dialogCloseVariants())

const closeIconClasses = cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]')
const explicitLayerStyle = computed(() => props.zIndex === undefined ? undefined : { zIndex: props.zIndex })

const contentStyle = computed(() => {
    const style: Record<string, string> = {}

    if (props.fullscreen) {
        style.position = 'fixed'
        style.inset = '0'
        style.margin = '0'
        style.translate = 'none'
    } else {
        Object.assign(style, composableContentStyle.value)
        if (composableContentStyle.value.transform) style.translate = 'none'
    }

    return style
})

function handleDismiss(event: Event) {
    event.preventDefault()
    void handleClose()
}

// forceMount 优先于 destroyOnClose：forceMount 旨在保持内容挂载（如保留输入状态），
// destroyOnClose 的销毁语义与其冲突，二者同时启用时忽略 destroyOnClose
const isSlotPresent = ref(
    !props.destroyOnClose || props.forceMount || !!dialogContext?.open.value
)
let destroySlotTimer: ReturnType<typeof setTimeout> | null = null

function clearDestroySlotTimer() {
    if (destroySlotTimer) {
        clearTimeout(destroySlotTimer)
        destroySlotTimer = null
    }
}

watch(
    () => dialogContext?.open.value,
    (open, prevOpen) => {
        if (!dialogContext) {
            // 无 DialogRoot 上下文（如测试挂载路径）时与初始值保持同一优先级规则
            isSlotPresent.value = !props.destroyOnClose || props.forceMount === true
            return
        }
        if (open) {
            clearDestroySlotTimer()
            isSlotPresent.value = true
        } else if (props.destroyOnClose && !props.forceMount) {
            if (prevOpen === true) {
                clearDestroySlotTimer()
                destroySlotTimer = setTimeout(() => {
                    isSlotPresent.value = false
                    destroySlotTimer = null
                }, props.destroyDelay)
            } else {
                isSlotPresent.value = false
            }
        } else {
            isSlotPresent.value = true
        }
    },
    { immediate: true }
)

onMounted(() => {
    emit('open')
})

onBeforeUnmount(() => {
    pendingClose = undefined
    clearDestroySlotTimer()
})
</script>

<template>
    <DialogPortalPrimitive>
        <DialogOverlay
            :force-mount="props.forceMount"
            :style="explicitLayerStyle"
            :inert="modalLayer.deferred.value || dialogContext?.open.value === false"
        />
        <component
            :is="modalLayer.deferred.value ? Primitive : DialogContentPrimitive"
            v-if="!modalLayer.deferred.value || dialogContext?.open.value || props.forceMount"
            v-bind="deferredContentAttrs"
            as-child
            :class="contentClasses"
            :style="[modalLayer.style.value, contentStyle, explicitLayerStyle]"
            :force-mount="modalLayer.deferred.value ? undefined : props.forceMount"
            @pointerdown="onDragStart"
            @escape-key-down="handleDismiss"
            @pointer-down-outside="handleDismiss"
            @open-auto-focus="modalLayer.ref"
            @close-auto-focus="modalLayer.restoreFocus"
        >
            <div :ref="setContentElement">
                <slot v-if="!destroyOnClose || isSlotPresent" />
                <Primitive
                    v-if="showCloseButton"
                    as="button"
                    type="button"
                    :class="closeClasses"
                    @click="handleClose"
                >
                    <X :class="closeIconClasses" aria-hidden="true" />
                    <span class="sr-only">{{ t('dialog.close') }}</span>
                </Primitive>

                <template v-if="resizable && !fullscreen">
                    <div
                        class="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize"
                        @pointerdown="(e: PointerEvent) => onResizeStart(e, 'se' as ResizeCorner)"
                    />
                    <div
                        class="absolute bottom-0 left-0 w-4 h-4 cursor-sw-resize"
                        @pointerdown="(e: PointerEvent) => onResizeStart(e, 'sw' as ResizeCorner)"
                    />
                    <div
                        class="absolute top-0 right-0 w-4 h-4 cursor-ne-resize"
                        @pointerdown="(e: PointerEvent) => onResizeStart(e, 'ne' as ResizeCorner)"
                    />
                    <div
                        class="absolute top-0 left-0 w-4 h-4 cursor-nw-resize"
                        @pointerdown="(e: PointerEvent) => onResizeStart(e, 'nw' as ResizeCorner)"
                    />
                </template>
            </div>
        </component>
    </DialogPortalPrimitive>
</template>
