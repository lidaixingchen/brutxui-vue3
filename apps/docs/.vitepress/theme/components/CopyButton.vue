<script setup lang="ts">
import { computed } from 'vue'
import { useClipboard } from 'brutx-ui-vue'
import { Check, Copy } from '@lucide/vue'
import { cn } from '../lib/utils'

interface Props {
    text: string
    iconSize?: number
    class?: string
}

const props = withDefaults(defineProps<Props>(), {
    iconSize: 16,
    class: '',
})

const { copy, copied } = useClipboard()

function handleCopy() {
    return copy(props.text)
}

const buttonClass = computed(() =>
    cn(
        'inline-flex items-center justify-center border-3 border-brutal font-black text-xs',
        'transition-all duration-150',
        copied.value
            ? 'bg-brutal-accent text-black shadow-brutal-sm'
            : 'bg-brutal-secondary text-black shadow-brutal-sm hover:bg-brutal-accent hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg active:translate-y-[var(--brutal-pressed-offset,2px)] active:shadow-none',
        props.class,
    ),
)
</script>

<template>
    <button
        type="button"
        :class="buttonClass"
        :title="copied ? 'Copied!' : 'Copy to clipboard'"
        :aria-label="copied ? 'Copied' : 'Copy to clipboard'"
        @click="handleCopy"
    >
        <Check v-if="copied" :size="iconSize" :stroke-width="3" />
        <Copy v-else :size="iconSize" :stroke-width="3" />
    </button>
</template>
