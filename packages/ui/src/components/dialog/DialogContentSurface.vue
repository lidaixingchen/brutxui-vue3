<script setup lang="ts">
import { computed } from 'vue'
import { Presence, injectDialogRootContext, useId, type PrimitiveProps } from 'reka-ui'
import DialogPanelSurface from './DialogPanelSurface.vue'

defineOptions({ inheritAttrs: false })

defineProps<{
    forceMount?: boolean
    deferred?: boolean
    as?: PrimitiveProps['as']
    asChild?: boolean
    onPanelChange?: (panel: HTMLElement | null) => void
}>()

const context = injectDialogRootContext(null)
const open = computed(() => context?.open.value ?? true)

if (context) {
    // 保留的插槽可以先于对话框原语挂载。
    context.titleId ||= useId(undefined, 'reka-dialog-title')
    context.descriptionId ||= useId(undefined, 'reka-dialog-description')
}
</script>

<template>
    <Presence v-slot="{ present }" :present="open" :force-mount="forceMount">
        <DialogPanelSurface
            v-bind="$attrs"
            :open="open"
            :active="open || present"
            :deferred="deferred"
            :as="as"
            :as-child="asChild"
            :on-panel-change="onPanelChange"
        >
            <slot />
        </DialogPanelSurface>
    </Presence>
</template>
