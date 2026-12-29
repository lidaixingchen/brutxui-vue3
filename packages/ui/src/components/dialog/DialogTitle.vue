<script setup lang="ts">
import { computed } from 'vue'
import { DialogTitle as DialogTitlePrimitive } from 'reka-ui'
import { useDialogTextElement } from '@/lib/dialog-text'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'

interface DialogTitleProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

defineOptions({ inheritAttrs: false })

const props = defineProps<DialogTitleProps>()

const TitleElement = useDialogTextElement(DialogTitlePrimitive, 'title')

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-xl font-black tracking-tight', props.class)
)
</script>

<template>
    <TitleElement v-bind="$attrs" :class="classes">
        <slot />
    </TitleElement>
</template>
