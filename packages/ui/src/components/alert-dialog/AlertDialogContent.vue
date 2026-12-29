<script setup lang="ts">
import { computed, mergeProps, provide } from 'vue'
import type { ClassValue } from 'clsx'
import {
    injectDialogRootContext,
    AlertDialogPortal as AlertDialogPortalPrimitive,
    AlertDialogOverlay as AlertDialogOverlayPrimitive,
    AlertDialogContent as AlertDialogContentPrimitive,
} from 'reka-ui'
import { ModalBackdropTarget } from '@/lib/modal-backdrop'
import { cn } from '@/lib/utils'
import { overlayVariants } from '@/lib/modal-variants'
import { alertDialogPanelKey } from './alert-dialog-context'
import { alertDialogContentVariants } from './alert-dialog-variants'
import { modalFocusListeners } from '@/lib/focus-visibility'
import { useDialogPortal, type DialogPanelAttributes } from '@/lib/dialog-portal'

// 根节点为 Portal，外部属性与焦点监听器合并到内容原语。
defineOptions({ inheritAttrs: false })

interface AlertDialogContentProps extends /* @vue-ignore */ DialogPanelAttributes {
    class?: ClassValue
    /** 遮罩层自定义类名：合并进 overlay，供二次封装定制遮罩样式 */
    overlayClass?: ClassValue
}

const props = defineProps<AlertDialogContentProps>()
const modalLayer = useDialogPortal()
const dialog = injectDialogRootContext(null)
if (dialog) provide(alertDialogPanelKey, dialog)

function focusOnOpen(event: Event) {
    modalLayer.openAutoFocus(event)
    if (event.defaultPrevented) return

    // 操作按钮可以排在取消按钮之前，或是面板内唯一的可聚焦元素。
    event.preventDefault()
    const panel = event.target as HTMLElement
    const cancel = panel.querySelector<HTMLElement>('[data-alert-dialog-cancel]')
    cancel?.focus({ preventScroll: true })
    if (panel.ownerDocument.activeElement !== cancel) panel.focus({ preventScroll: true })
}

const overlayClasses = computed(() => cn(overlayVariants(), props.overlayClass))

const contentClasses = computed(() =>
    cn(alertDialogContentVariants(), props.class)
)
</script>

<template>
    <AlertDialogPortalPrimitive ref="themePortal">
        <div ref="themeHost" class="contents" v-bind="{ 'data-brutx-portal': 'alert-dialog' }">
            <AlertDialogOverlayPrimitive :class="overlayClasses" :style="modalLayer.overlayStyle.value">
                <ModalBackdropTarget />
            </AlertDialogOverlayPrimitive>
            <AlertDialogContentPrimitive
                v-bind="mergeProps($attrs, modalFocusListeners)"
                :ref="modalLayer.ref"
                :class="contentClasses"
                :style="[modalLayer.style.value, $attrs.style]"
                @open-auto-focus="focusOnOpen"
            >
                <slot />
            </AlertDialogContentPrimitive>
        </div>
    </AlertDialogPortalPrimitive>
</template>
