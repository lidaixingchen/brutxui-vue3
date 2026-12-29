<script setup lang="ts">
import { computed } from 'vue'
import { DialogTitle as DialogTitlePrimitive } from 'reka-ui'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'

interface DialogTitleProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

const props = defineProps<DialogTitleProps>()

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-xl font-black tracking-tight', props.class)
)
</script>

<template>
    <DialogTitlePrimitive v-bind="{ 'data-dialog-title': '' }" :class="classes">
        <slot />
    </DialogTitlePrimitive>
</template>
