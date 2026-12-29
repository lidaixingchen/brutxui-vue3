<script setup lang="ts">
import { computed, mergeProps, nextTick, ref, toRef, useTemplateRef, watch } from 'vue'
import {
    DialogRoot,
    DialogPortal,
    DialogOverlay,
    DialogContent,
    DialogTitle,
    DialogDescription,
    DialogClose,
} from 'reka-ui'
import {
    Info,
    CheckCircle2,
    AlertTriangle,
    AlertCircle,
    X,
} from '@lucide/vue'
import Button from '../button/Button.vue'
import Input from '../input/Input.vue'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import type { DialogPanelAttributes } from '@/lib/dialog-portal'
import { ModalBackdropTarget } from '@/lib/modal-backdrop'
import { beginModalFocus, modalFocusListeners } from '@/lib/focus-visibility'
import { modalCloseButtonVariants } from '@/lib/modal-variants'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import {
    messageBoxCardVariants,
    messageBoxIconVariants,
    type MessageBoxType,
} from './message-box-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { usePortalThemeInheritance } from '@/lib/portal-theme'
import { useModalOverlayLayer } from '@/lib/overlay-layer'

defineOptions({ inheritAttrs: false })

export interface MessageBoxProps extends /* @vue-ignore */ DialogPanelAttributes {
    open?: boolean
    title?: string
    message?: string
    type?: MessageBoxType
    showCancelButton?: boolean
    showCloseButton?: boolean
    confirmButtonText?: string
    cancelButtonText?: string
    confirmButtonClass?: string
    cancelButtonClass?: string
    showInput?: boolean
    inputPlaceholder?: string
    inputValue?: string
    inputPattern?: RegExp
    inputErrorMessage?: string
    zIndex?: number
    class?: string
}

const props = withDefaults(defineProps<MessageBoxProps>(), {
    open: true,
    title: undefined,
    message: undefined,
    type: 'info',
    showCancelButton: true,
    showCloseButton: true,
    confirmButtonText: undefined,
    cancelButtonText: undefined,
    confirmButtonClass: undefined,
    cancelButtonClass: undefined,
    showInput: false,
    inputPlaceholder: undefined,
    inputValue: '',
    inputPattern: undefined,
    inputErrorMessage: undefined,
    zIndex: undefined,
    class: undefined,
})

const emit = defineEmits<{
    (e: 'update:open', val: boolean): void
    (e: 'confirm', val?: string): void
    (e: 'cancel'): void
}>()

const { t } = useLocale()
const themeAnchor = useTemplateRef<HTMLElement>('themeAnchor')
const themeHost = useTemplateRef<HTMLElement>('themeHost')
const modalLayer = useModalOverlayLayer({
    root: { open: toRef(() => props.open), modal: true },
    zIndex: toRef(() => props.zIndex),
})
const invokingElement = modalLayer.invokingElement
usePortalThemeInheritance(computed(() => invokingElement?.isConnected ? invokingElement : themeAnchor.value), themeHost, element => element)
const overlayAttrs = computed(() => ({
    inert: modalLayer.deferred.value || !props.open,
} satisfies NativeElementAttributes))

const deferredContentAttrs = computed(() => modalLayer.deferred.value
    ? { inert: true, role: 'dialog', 'data-state': 'open' }
    : {})
const explicitLayerStyle = computed(() => props.zIndex === undefined ? undefined : { zIndex: props.zIndex })

const IME_PROCESS_KEY_CODE = 229

const promptInput = useTemplateRef('promptInput')
const currentInputValue = ref(props.inputValue ?? '')
const hasValidationError = ref(false)

watch(
    () => props.open,
    (opened) => {
        if (opened) {
            currentInputValue.value = props.inputValue ?? ''
            hasValidationError.value = false
        }
    }
)

watch(
    () => props.inputValue,
    (newVal) => {
        currentInputValue.value = newVal ?? ''
    }
)

watch(currentInputValue, () => {
    if (hasValidationError.value) {
        hasValidationError.value = false
    }
})

const displayTitle = computed(() => props.title?.trim() || t('messageBox.defaultTitle'))
const messageText = computed(() => props.message?.trim() || '')
const description = computed(() => messageText.value || displayTitle.value)
const confirmText = computed(() => props.confirmButtonText?.trim() || t('messageBox.confirm'))
const cancelText = computed(() => props.cancelButtonText?.trim() || t('messageBox.cancel'))
const errorMessageText = computed(() => props.inputErrorMessage?.trim() || t('messageBox.inputError'))

const cardClasses = computed(() => cn(messageBoxCardVariants(), props.class))
const iconWrapperClasses = computed(() => messageBoxIconVariants({ type: props.type }))
const iconClasses = computed(() => cn(iconSizeVariants({ size: 'md' }), 'stroke-[2.5]'))
const closeIconClasses = computed(() => cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]'))
const closeButtonClasses = modalCloseButtonVariants({ placement: 'inline', motion: 'sm' })
const cancelButtonClasses = computed(() => cn(
    'h-auto min-h-11 min-w-0 py-1.5 whitespace-normal wrap-anywhere',
    props.cancelButtonClass,
))
const confirmButtonClasses = computed(() => cn(
    'h-auto min-h-11 min-w-0 py-1.5 whitespace-normal wrap-anywhere',
    props.confirmButtonClass,
))
const descriptionClasses = computed(() => messageText.value
    ? 'text-sm font-medium text-brutal-muted-foreground leading-relaxed wrap-anywhere'
    : 'sr-only'
)

const typeIconComponent = computed(() => {
    switch (props.type) {
        case 'success':
            return CheckCircle2
        case 'warning':
            return AlertTriangle
        case 'error':
            return AlertCircle
        case 'info':
        default:
            return Info
    }
})

function handleOpenAutoFocus(event: Event): void {
    const input = event.defaultPrevented ? null : promptInput.value
    if (input) event.preventDefault()
    beginModalFocus(event, modalLayer.ref)
    input?.focus()
}

function handleInputEnter(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || event.keyCode === IME_PROCESS_KEY_CODE) return
    event.preventDefault()
    handleConfirm()
}

function handleConfirm(): void {
    if (props.showInput) {
        if (props.inputPattern) {
            const pattern = new RegExp(props.inputPattern.source, props.inputPattern.flags)
            if (!pattern.test(currentInputValue.value)) {
                hasValidationError.value = true
                void nextTick(() => promptInput.value?.focus())
                return
            }
        }
        emit('confirm', currentInputValue.value)
    } else {
        emit('confirm')
    }
    emit('update:open', false)
}

function handleOpenChange(open: boolean): void {
    if (!open) emit('cancel')
    emit('update:open', open)
}
</script>

<template>
    <span ref="themeAnchor" hidden />
    <DialogRoot
        :open="props.open"
        @update:open="handleOpenChange"
    >
        <DialogPortal>
            <div ref="themeHost" class="contents">
                <DialogOverlay
                    class="fixed inset-0 z-dialog bg-brutal-overlay backdrop-blur-xs transition-opacity data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:pointer-events-none"
                    :style="[modalLayer.overlayStyle.value, explicitLayerStyle]"
                    v-bind="overlayAttrs"
                >
                    <ModalBackdropTarget />
                </DialogOverlay>
                <component
                    :is="modalLayer.deferred.value ? 'div' : DialogContent"
                    v-if="!modalLayer.deferred.value || props.open"
                    v-bind="mergeProps({ ...$attrs, ...deferredContentAttrs }, modalFocusListeners)"
                    :ref="modalLayer.ref"
                    data-brutx-portal="message-box"
                    :class="cardClasses"
                    :style="[modalLayer.style.value, explicitLayerStyle]"
                    @open-auto-focus="handleOpenAutoFocus"
                    @close-auto-focus="modalLayer.restoreFocus"
                >
                    <!-- 顶部标题与关闭按钮 -->
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex min-w-0 items-center gap-2">
                            <div :class="iconWrapperClasses" aria-hidden="true">
                                <component :is="typeIconComponent" :class="iconClasses" />
                            </div>
                            <DialogTitle class="min-w-0 whitespace-normal wrap-anywhere text-balance text-lg font-black tracking-tight text-brutal-fg">
                                {{ displayTitle }}
                            </DialogTitle>
                        </div>
                        <DialogClose v-if="props.showCloseButton" :class="closeButtonClasses">
                            <X :class="closeIconClasses" aria-hidden="true" />
                            <span class="sr-only">{{ t('dialog.close') }}</span>
                        </DialogClose>
                    </div>

                    <!-- 消息正文与输入框 -->
                    <div class="flex min-w-0 flex-col gap-4">
                        <DialogDescription :class="descriptionClasses">
                            {{ description }}
                        </DialogDescription>

                        <div v-if="props.showInput" class="flex flex-col gap-1.5">
                            <Input
                                ref="promptInput"
                                v-model="currentInputValue"
                                :aria-label="description"
                                :placeholder="props.inputPlaceholder"
                                :variant="hasValidationError ? 'error' : 'default'"
                                :error-message="hasValidationError ? errorMessageText : undefined"
                                @keydown.enter="handleInputEnter"
                            />
                        </div>
                    </div>

                    <!-- 底部操作按钮组 -->
                    <div class="mt-2 flex min-w-0 flex-wrap justify-end gap-3">
                        <Button
                            v-if="props.showCancelButton"
                            variant="outline"
                            :class="cancelButtonClasses"
                            @click="handleOpenChange(false)"
                        >
                            {{ cancelText }}
                        </Button>
                        <Button
                            variant="default"
                            :class="confirmButtonClasses"
                            @click="handleConfirm"
                        >
                            {{ confirmText }}
                        </Button>
                    </div>
                </component>
            </div>
        </DialogPortal>
    </DialogRoot>
</template>
