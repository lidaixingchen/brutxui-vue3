<script setup lang="ts">
import { computed } from 'vue'
import { DialogDescription as DialogDescriptionPrimitive } from 'reka-ui'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'
import { optionalSlotElement } from '@/lib/slot-utils'

interface SheetDescriptionProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

const props = defineProps<SheetDescriptionProps>()
const DescriptionElement = optionalSlotElement(DialogDescriptionPrimitive)

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-sm text-brutal-muted-foreground font-medium', props.class)
)
</script>

<template>
    <DescriptionElement data-dialog-description :class="classes">
        <slot />
    </DescriptionElement>
</template>
