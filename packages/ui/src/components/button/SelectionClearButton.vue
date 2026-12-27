<script setup lang="ts">
import { computed, type ButtonHTMLAttributes } from 'vue'
import { X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { clearableButtonClasses } from '@/lib/clearable-trigger-variants'
import Button from './Button.vue'

interface SelectionClearButtonProps extends /* @vue-ignore */ Pick<ButtonHTMLAttributes, 'aria-label' | 'onClick' | 'onPointerdown' | 'onKeydown'> {
    iconClass?: string
}

const props = defineProps<SelectionClearButtonProps>()
const iconClasses = computed(() => cn('size-3.5 stroke-3', props.iconClass))
</script>

<template>
    <Button type="button" size="icon" variant="ghost" class="border-0 transition-colors" :class="clearableButtonClasses">
        <X :class="iconClasses" aria-hidden="true" />
    </Button>
</template>
