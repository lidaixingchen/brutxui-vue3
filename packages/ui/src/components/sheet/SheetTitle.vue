<script setup lang="ts">
import { computed } from 'vue'
import { DialogTitle as DialogTitlePrimitive } from 'reka-ui'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'
import { optionalSlotElement } from '@/lib/slot-utils'

interface SheetTitleProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

const props = defineProps<SheetTitleProps>()
const TitleElement = optionalSlotElement(DialogTitlePrimitive)

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-lg font-black tracking-tight text-brutal-fg', props.class)
)
</script>

<template>
    <TitleElement data-dialog-title :class="classes">
        <slot />
    </TitleElement>
</template>
