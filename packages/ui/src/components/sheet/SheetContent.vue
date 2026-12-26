<script setup lang="ts">
import { computed } from 'vue'
import {
    DialogPortal as DialogPortalPrimitive,
    DialogOverlay as DialogOverlayPrimitive,
    DialogContent as DialogContentPrimitive,
    DialogClose as DialogClosePrimitive,
} from 'reka-ui'
import { type VariantProps } from 'class-variance-authority'
import { X } from '@lucide/vue'
import { ModalBackdropTarget } from '@/lib/modal-backdrop'
import { cn } from '@/lib/utils'
import { sheetVariants } from './sheet-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { modalCloseButtonVariants, modalCloseTextFlow, overlayVariants } from '@/lib/modal-variants'
import { useLocale } from '@/composables/useLocale'
import { revealModalFocus, revealModalTab } from '@/lib/focus-visibility'
import { useDialogPortal, type DialogPanelAttributes } from '@/lib/dialog-portal'

defineOptions({
    inheritAttrs: false,
})

type SheetVariantProps = VariantProps<typeof sheetVariants>

interface SheetContentProps extends /* @vue-ignore */ DialogPanelAttributes {
    side?: NonNullable<SheetVariantProps['side']>
    class?: string
}

const props = withDefaults(defineProps<SheetContentProps>(), {
    side: 'right',
    class: undefined,
})

const { t } = useLocale()
const modalLayer = useDialogPortal()

const CLOSE_BUTTON_PLACEMENT_MAP: Record<NonNullable<SheetVariantProps['side']>, 'sheet-left' | 'sheet-right'> = {
    left: 'sheet-left',
    right: 'sheet-right',
    top: 'sheet-right',
    bottom: 'sheet-right',
}

const overlayClasses = computed(() => overlayVariants())

const closePlacement = computed(() => CLOSE_BUTTON_PLACEMENT_MAP[props.side])
const contentClasses = computed(() =>
    cn(sheetVariants({ side: props.side }), modalCloseTextFlow[closePlacement.value], props.class)
)

const closeClasses = computed(() =>
    cn(modalCloseButtonVariants({ placement: closePlacement.value, motion: 'sm' }))
)

const closeIconClasses = cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]')
</script>

<template>
    <DialogPortalPrimitive ref="themePortal">
        <div ref="themeHost" class="contents" data-brutx-portal="sheet">
            <DialogOverlayPrimitive :class="overlayClasses" :style="modalLayer.overlayStyle.value">
                <ModalBackdropTarget />
            </DialogOverlayPrimitive>
            <DialogContentPrimitive
                v-bind="$attrs"
                :ref="modalLayer.ref"
                :class="contentClasses"
                :style="[modalLayer.style.value, $attrs.style]"
                @open-auto-focus="modalLayer.openAutoFocus"
                @focusin="revealModalFocus"
                @keydown.capture.tab="revealModalTab"
            >
                <slot />
                <DialogClosePrimitive :class="closeClasses">
                    <X :class="closeIconClasses" aria-hidden="true" />
                    <span class="sr-only">{{ t('sheet.close') }}</span>
                </DialogClosePrimitive>
            </DialogContentPrimitive>
        </div>
    </DialogPortalPrimitive>
</template>
