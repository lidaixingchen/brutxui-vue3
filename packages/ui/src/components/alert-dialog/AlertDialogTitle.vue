<script setup lang="ts">
import { computed, type FunctionalComponent } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogTitle as AlertDialogTitlePrimitive } from 'reka-ui'
import { useLocale } from '@/composables/useLocale'
import { hasSlotContent } from '@/lib/slot-utils'
import { cn } from '@/lib/utils'
import { alertDialogTitleVariants } from './alert-dialog-variants'

interface AlertDialogTitleProps {
    class?: ClassValue
}

const props = defineProps<AlertDialogTitleProps>()
const { t } = useLocale()

const TitleContent: FunctionalComponent = (_, { slots }) => {
    const content = slots.default?.()
    return hasSlotContent(content) ? content : t('dialog.alertTitle')
}

const classes = computed(() =>
    cn(alertDialogTitleVariants(), props.class)
)
</script>

<template>
    <AlertDialogTitlePrimitive data-dialog-title :class="classes">
        <TitleContent><slot /></TitleContent>
    </AlertDialogTitlePrimitive>
</template>
