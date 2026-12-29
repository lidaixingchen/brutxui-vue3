<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogDescription as AlertDialogDescriptionPrimitive } from 'reka-ui'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { alertDialogDescriptionVariants } from './alert-dialog-variants'

interface AlertDialogDescriptionProps extends /* @vue-ignore */ TextElementAttributes {
    class?: ClassValue
}

const props = defineProps<AlertDialogDescriptionProps>()

const classes = computed(() =>
    cn(alertDialogDescriptionVariants(), props.class)
)
</script>

<template>
    <AlertDialogDescriptionPrimitive v-bind="{ 'data-dialog-description': '' }" :class="classes">
        <slot />
    </AlertDialogDescriptionPrimitive>
</template>
