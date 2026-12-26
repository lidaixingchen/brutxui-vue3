<script setup lang="ts">
import { computed } from 'vue'
import {
    DialogPortal as DialogPortalPrimitive,
    DialogClose as DialogClosePrimitive,
} from 'reka-ui'
import { type VariantProps } from 'class-variance-authority'
import { X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import DialogOverlay from './DialogOverlay.vue'
import { releaseDialogBackdrop } from './dialog-modal-owner'
import DialogContentSurface from './DialogContentSurface.vue'
import { dialogContentVariants, dialogCloseVariants, dialogViewportClasses } from './dialog-variants'
import { modalCloseTextFlow } from '@/lib/modal-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { beginModalFocus } from '@/lib/focus-visibility'
import { useModalOverlayLayer } from '@/lib/overlay-layer'
import { useDialogPortalTheme } from '@/lib/portal-theme'

defineOptions({ inheritAttrs: false })

type DialogContentVariantProps = VariantProps<typeof dialogContentVariants>

interface DialogContentProps {
    showCloseButton?: boolean
    size?: NonNullable<DialogContentVariantProps['size']>
    /** 入场动效形态：fade-zoom 流体淡入 / shutter 百叶窗机械展开 */
    entrance?: NonNullable<DialogContentVariantProps['entrance']>
    forceMount?: boolean
    class?: string
}

const props = withDefaults(defineProps<DialogContentProps>(), {
    showCloseButton: true,
    size: 'default',
    entrance: 'fade-zoom',
    forceMount: undefined,
    class: undefined,
})

const { t } = useLocale()
const modalLayer = useModalOverlayLayer()
useDialogPortalTheme()

const contentClasses = computed(() =>
    cn(
        dialogContentVariants({ size: props.size, entrance: props.entrance }),
        dialogViewportClasses,
        props.showCloseButton && modalCloseTextFlow.dialog,
        props.class
    )
)

// 无响应式依赖：普通常量（与 closeIconClasses 一致）
const closeClasses = cn(dialogCloseVariants())

const closeIconClasses = cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]')
</script>

<template>
    <DialogPortalPrimitive ref="themePortal">
        <div ref="themeHost" class="contents">
            <DialogOverlay data-dialog-backdrop @after-leave="releaseDialogBackdrop" />
            <DialogContentSurface
                :invoking-element="modalLayer.invokingElement"
                v-bind="$attrs"
                :on-panel-change="modalLayer.ref"
                :class="contentClasses"
                :force-mount="props.forceMount"
                :style="[modalLayer.style.value, $attrs.style]"
                @open-auto-focus="beginModalFocus($event, modalLayer.ref)"
            >
                <slot />
                <DialogClosePrimitive v-if="showCloseButton" :class="closeClasses">
                    <X :class="closeIconClasses" aria-hidden="true" />
                    <span class="sr-only">{{ t('dialog.close') }}</span>
                </DialogClosePrimitive>
            </DialogContentSurface>
        </div>
    </DialogPortalPrimitive>
</template>
