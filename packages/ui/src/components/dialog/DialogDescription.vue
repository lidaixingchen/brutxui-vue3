<script setup lang="ts">
import { computed } from 'vue'
import { DialogDescription as DialogDescriptionPrimitive } from 'reka-ui'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'

interface DialogDescriptionProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

const props = defineProps<DialogDescriptionProps>()

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-sm text-brutal-muted-foreground font-medium', props.class)
)

defineOptions({ inheritAttrs: false })
</script>

<template>
    <DialogDescriptionPrimitive :class="classes" v-bind="{ 'data-dialog-description': '', ...$attrs }">
        <slot />
    </DialogDescriptionPrimitive>
</template>
