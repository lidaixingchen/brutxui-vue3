<script setup lang="ts">
import { computed } from 'vue'
import { Button, useClipboard, useLocale } from 'brutx-ui-vue'
import { Check, Copy, X } from '@lucide/vue'

interface Props {
    text: string
    label?: string
    iconSize?: number
    class?: string
}

const props = withDefaults(defineProps<Props>(), {
    iconSize: 16,
    label: undefined,
    class: undefined,
})

const { t } = useLocale()
const { copy, state } = useClipboard()
const announcement = computed(() => {
    if (state.value === 'copied') return t('copyToClipboard.copied')
    if (state.value === 'failed') return t('copyToClipboard.copyFailed')
    return ''
})
const accessibleLabel = computed(() => announcement.value || (props.label ?? t('copyToClipboard.copy')))
</script>

<template>
    <Button
        type="button"
        size="icon"
        :variant="state === 'copied' ? 'success' : state === 'failed' ? 'danger' : 'secondary'"
        :class="props.class"
        :title="accessibleLabel"
        :aria-label="accessibleLabel"
        @click="copy(props.text)"
    >
        <Check v-if="state === 'copied'" :size="iconSize" :stroke-width="3" aria-hidden="true" />
        <X v-else-if="state === 'failed'" :size="iconSize" :stroke-width="3" aria-hidden="true" />
        <Copy v-else :size="iconSize" :stroke-width="3" aria-hidden="true" />
    </Button>
    <span class="sr-only" role="status">{{ announcement }}</span>
</template>
