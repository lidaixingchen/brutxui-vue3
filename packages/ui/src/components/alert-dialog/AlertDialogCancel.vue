<script setup lang="ts">
import { computed, inject } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogCancel as RekaAlertDialogCancel, DialogClose, injectDialogRootContext } from 'reka-ui'
import { alertDialogPanelKey } from './alert-dialog-context'
import { cn } from '@/lib/utils'
import { buttonVariants } from '../button/button-variants'

interface AlertDialogCancelProps {
    class?: ClassValue
}

const props = defineProps<AlertDialogCancelProps>()

const panel = inject(alertDialogPanelKey, null)
const dialog = injectDialogRootContext(null)
const AlertDialogCancelPrimitive = panel && panel === dialog ? DialogClose : RekaAlertDialogCancel

const classes = computed(() =>
    cn(buttonVariants({ variant: 'outline' }), props.class)
)
</script>

<template>
    <AlertDialogCancelPrimitive data-alert-dialog-cancel :class="classes">
        <slot />
    </AlertDialogCancelPrimitive>
</template>
