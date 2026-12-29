<script setup lang="ts">
import { computed } from 'vue'
import { DialogTitle as DialogTitlePrimitive } from 'reka-ui'
import { useDialogTextElement } from '@/lib/dialog-text'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { modalHeadingTextClasses } from '@/lib/modal-variants'

interface SheetTitleProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

defineOptions({ inheritAttrs: false })

const props = defineProps<SheetTitleProps>()

const TitleElement = useDialogTextElement(DialogTitlePrimitive, 'title', { optional: true })

const classes = computed(() =>
    cn(modalHeadingTextClasses, 'text-lg font-black tracking-tight text-brutal-fg', props.class)
)
</script>

<template>
    <TitleElement v-bind="$attrs" :class="classes">
        <slot />
    </TitleElement>
</template>
