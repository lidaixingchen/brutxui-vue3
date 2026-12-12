<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, shallowRef, watch, type ComponentPublicInstance } from 'vue'
import { DialogContent as DialogContentPrimitive, Primitive, injectDialogRootContext, type DialogContentEmits, type PrimitiveProps } from 'reka-ui'
import { getDocument, getMutationObserverCtor } from '@/lib/env'
import { captureDialogAria } from './dialog-aria-lease'
import { useDialogModalOwner } from './dialog-modal-owner'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
    open: boolean
    active: boolean
    deferred?: boolean
    as?: PrimitiveProps['as']
    asChild?: boolean
    onPanelChange?: (panel: HTMLElement | null) => void
}>()

const emit = defineEmits<DialogContentEmits>()
const context = injectDialogRootContext(null)
const instance = getCurrentInstance()!
const scope = shallowRef<HTMLElement | null>(null)
const panel = shallowRef<HTMLElement | null>(null)
const owner = computed(() => panel.value?.ownerDocument ?? getDocument())
const ownsModal = useDialogModalOwner(
    owner,
    () => !!context && props.active && !props.deferred,
    () => context?.modal.value ?? true,
    () => context?.open.value ?? props.open,
)

let ariaLease: ReturnType<typeof captureDialogAria> | undefined

watch(ownsModal, active => {
    ariaLease?.release()
    const document = owner.value
    ariaLease = active && context?.modal.value && document ? captureDialogAria(document) : undefined
}, { flush: 'sync' })
onBeforeUnmount(() => ariaLease?.release())

function getElement(value: Element | ComponentPublicInstance | null): HTMLElement | null {
    const root = value && '$el' in value ? value.$el : value
    return root instanceof HTMLElement ? root : null
}

function setScope(value: Element | ComponentPublicInstance | null) {
    scope.value = getElement(value)
    if (scope.value && ariaLease) void nextTick(ariaLease.acquire)
}

function updatePanel(element: HTMLElement) {
    const previous = panel.value
    panel.value = element
    if (!props.asChild || !previous || previous === element || !props.open) return

    void nextTick(() => {
        if (props.open && panel.value === element && scope.value?.contains(element)
            && !scope.value.contains(element.ownerDocument.activeElement) && !dispatchOpenAutoFocus(element)) {
            focusPanel(element)
        }
    })
}

function setPanel(value: Element | ComponentPublicInstance | null) {
    const element = getElement(value)
    if (element) {
        updatePanel(element)
    } else {
        const previous = panel.value
        void nextTick(() => {
            if (panel.value === previous && !previous?.isConnected) panel.value = null
        })
    }
}

defineExpose({ get $el() { return panel.value ?? instance.vnode.el } })

function dispatchOpenAutoFocus(element: HTMLElement) {
    const event = new Event('focusScope.autoFocusOnMount', { cancelable: true })
    element.addEventListener(event.type, () => emit('openAutoFocus', event), { once: true })
    element.dispatchEvent(event)
    return event.defaultPrevented
}

function findPanel(container: HTMLElement | null) {
    return container?.querySelector<HTMLElement>('[data-dialog-surface]') ?? null
}

function focusPanel(element: HTMLElement) {
    const candidates = element.querySelectorAll<HTMLElement>('input, button, select, textarea, a[href], [tabindex]')
    for (const candidate of candidates) {
        if (candidate.tabIndex < 0) continue
        candidate.focus({ preventScroll: true })
        if (candidate.ownerDocument.activeElement === candidate) return
    }
    element.focus({ preventScroll: true })
}

function openAutoFocus(event: Event) {
    ariaLease?.acquire()
    const element = findPanel(scope.value) ?? panel.value
    if (element) panel.value = element
    if (element && dispatchOpenAutoFocus(element)) {
        event.preventDefault()
        return
    }

    void nextTick(() => {
        const current = scope.value && findPanel(scope.value)
        if (!props.open || !current) return
        panel.value = current
        if (!element && dispatchOpenAutoFocus(current)) return
        if (!current.contains(current.ownerDocument.activeElement)) focusPanel(current)
    })
}

function closeAutoFocus(event: Event) {
    if (props.open) {
        event.preventDefault()
    } else {
        emit('closeAutoFocus', event)
    }
}

watch(scope, (container, _, onCleanup) => {
    const Observer = getMutationObserverCtor()
    if (!props.asChild || !Observer || !container) return
    const observer = new Observer(() => {
        const current = findPanel(container)
        if (!current || current === panel.value) return

        updatePanel(current)
    })
    observer.observe(container, { childList: true, subtree: true })
    onCleanup(() => observer.disconnect())
}, { flush: 'post', immediate: true })

watch(panel, (element) => {
    props.onPanelChange?.(element)
}, { flush: 'post' })
</script>

<template>
    <DialogContentPrimitive
        v-if="ownsModal && context"
        :id="undefined"
        as-child
        force-mount
        role="presentation"
        :aria-labelledby="undefined"
        :aria-describedby="undefined"
        @open-auto-focus="openAutoFocus"
        @close-auto-focus="closeAutoFocus"
        @escape-key-down="emit('escapeKeyDown', $event)"
        @focus-outside="emit('focusOutside', $event)"
        @interact-outside="emit('interactOutside', $event)"
        @pointer-down-outside="emit('pointerDownOutside', $event)"
    >
        <div :ref="setScope" class="contents" />
    </DialogContentPrimitive>
    <!-- 面板始终属于同一个 Teleport，焦点域卸载时原有节点回到 Portal。 -->
    <Teleport :to="scope" :disabled="!scope">
        <Primitive
            v-bind="$attrs"
            :id="$attrs.id ?? context?.contentId"
            :ref="setPanel"
            :as="as"
            :as-child="asChild"
            data-dialog-surface
            data-brutx-portal="dialog"
            :role="$attrs.role ?? 'dialog'"
            :tabindex="$attrs.tabindex ?? -1"
            :data-state="$attrs['data-state'] ?? (open ? 'open' : 'closed')"
            :aria-labelledby="$attrs['aria-labelledby'] ?? context?.titleId"
            :aria-describedby="$attrs['aria-describedby'] ?? context?.descriptionId"
            :aria-modal="$attrs['aria-modal'] ?? (ownsModal && context?.modal.value ? true : undefined)"
            :hidden="!active || $attrs.hidden"
            :inert="(!!context && !ownsModal) || $attrs.inert"
        >
            <slot />
        </Primitive>
    </Teleport>
</template>
