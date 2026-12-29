<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogTitle as AlertDialogTitlePrimitive } from 'reka-ui'
import { useLocale } from '@/composables/useLocale'
import { useDialogTextElement } from '@/lib/dialog-text'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { alertDialogTitleVariants } from './alert-dialog-variants'

interface AlertDialogTitleProps extends /* @vue-ignore */ TextElementAttributes {
    class?: ClassValue
}

defineOptions({ inheritAttrs: false })

const props = defineProps<AlertDialogTitleProps>()
const { t } = useLocale()

const TitleElement = useDialogTextElement(AlertDialogTitlePrimitive, 'title', { fallback: () => t('dialog.alertTitle') })

const classes = computed(() =>
    cn(alertDialogTitleVariants(), props.class)
)
</script>

<template>
    <TitleElement v-bind="$attrs" :class="classes">
        <slot />
    </TitleElement>
</template>
