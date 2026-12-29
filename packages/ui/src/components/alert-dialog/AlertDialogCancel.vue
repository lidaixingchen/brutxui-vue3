<script setup lang="ts">
import { computed, inject, type ButtonHTMLAttributes } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogCancel as RekaAlertDialogCancel, DialogClose, injectDialogRootContext, type PrimitiveProps } from 'reka-ui'
import { alertDialogPanelKey } from './alert-dialog-context'
import { cn } from '@/lib/utils'
import { buttonVariants } from '../button/button-variants'

interface AlertDialogCancelProps extends PrimitiveProps, /* @vue-ignore */ Omit<ButtonHTMLAttributes, 'class'> {
    class?: ClassValue
}

const props = withDefaults(defineProps<AlertDialogCancelProps>(), {
    as: undefined,
    asChild: undefined,
    class: undefined,
})

const panel = inject(alertDialogPanelKey, null)
const dialog = injectDialogRootContext(null)
const AlertDialogCancelPrimitive = panel && panel === dialog ? DialogClose : RekaAlertDialogCancel

const classes = computed(() =>
    cn(buttonVariants({ variant: 'outline' }), props.class)
)
</script>

<template>
    <AlertDialogCancelPrimitive :as="props.as" :as-child="props.asChild" v-bind="{ 'data-alert-dialog-cancel': '' }" :class="classes">
        <slot />
    </AlertDialogCancelPrimitive>
</template>
