<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogDescription as AlertDialogDescriptionPrimitive } from 'reka-ui'
import { cn } from '@/lib/utils'
import { alertDialogDescriptionVariants } from './alert-dialog-variants'

interface AlertDialogDescriptionProps {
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
