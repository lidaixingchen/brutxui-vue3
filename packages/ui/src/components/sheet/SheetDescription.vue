<script setup lang="ts">
import { computed } from 'vue'
import { DialogDescription as DialogDescriptionPrimitive } from 'reka-ui'
import { useDialogTextElement } from '@/lib/dialog-text'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'

interface SheetDescriptionProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

defineOptions({ inheritAttrs: false })

const props = defineProps<SheetDescriptionProps>()

const DescriptionElement = useDialogTextElement(DialogDescriptionPrimitive, 'description', { optional: true })

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-sm text-brutal-muted-foreground font-medium', props.class)
)
</script>

<template>
    <DescriptionElement v-bind="$attrs" :class="classes">
        <slot />
    </DescriptionElement>
</template>
