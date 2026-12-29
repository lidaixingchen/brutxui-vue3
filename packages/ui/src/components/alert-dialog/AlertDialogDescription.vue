<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogDescription as AlertDialogDescriptionPrimitive } from 'reka-ui'
import { useDialogTextElement } from '@/lib/dialog-text'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { alertDialogDescriptionVariants } from './alert-dialog-variants'

interface AlertDialogDescriptionProps extends /* @vue-ignore */ TextElementAttributes {
    class?: ClassValue
}

defineOptions({ inheritAttrs: false })

const props = defineProps<AlertDialogDescriptionProps>()

const DescriptionElement = useDialogTextElement(AlertDialogDescriptionPrimitive, 'description')

const classes = computed(() =>
    cn(alertDialogDescriptionVariants(), props.class)
)
</script>

<template>
    <DescriptionElement v-bind="$attrs" :class="classes">
        <slot />
    </DescriptionElement>
</template>
