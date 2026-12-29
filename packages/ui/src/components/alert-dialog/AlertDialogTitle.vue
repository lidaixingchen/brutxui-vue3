<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogTitle as AlertDialogTitlePrimitive } from 'reka-ui'
import { useLocale } from '@/composables/useLocale'
import { withSlotContent } from '@/lib/slot-utils'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { alertDialogTitleVariants } from './alert-dialog-variants'

interface AlertDialogTitleProps extends /* @vue-ignore */ TextElementAttributes {
    class?: ClassValue
}

const props = defineProps<AlertDialogTitleProps>()
const { t } = useLocale()

const TitleContent = withSlotContent(({ nodes, present }) => present ? nodes : t('dialog.alertTitle'))

const classes = computed(() =>
    cn(alertDialogTitleVariants(), props.class)
)
</script>

<template>
    <AlertDialogTitlePrimitive v-bind="{ 'data-dialog-title': '' }" :class="classes">
        <TitleContent><slot /></TitleContent>
    </AlertDialogTitlePrimitive>
</template>
