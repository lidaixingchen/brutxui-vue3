<script setup lang="ts">
import { computed } from 'vue'
import {
    DropdownMenuRadioItem as DropdownMenuRadioItemPrimitive,
    DropdownMenuItemIndicator as DropdownMenuItemIndicatorPrimitive,
} from 'reka-ui'
import { Circle } from '@lucide/vue'
import { dropdownMenuItemAttrs } from './dropdown-menu-variants'

interface DropdownMenuRadioItemProps {
    value: string
    dataTone?: 'danger'
    disabled?: boolean
    class?: string
}

const props = defineProps<DropdownMenuRadioItemProps>()

const emit = defineEmits<{
    select: [event: Event]
}>()

const itemAttrs = computed(() => dropdownMenuItemAttrs(props, true))
</script>

<template>
    <DropdownMenuRadioItemPrimitive
        :value="value"
        v-bind="itemAttrs"
        :disabled="disabled"
        @select="emit('select', $event)"
    >
        <span class="absolute start-2 flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">
            <DropdownMenuItemIndicatorPrimitive>
                <Circle class="h-2 w-2 fill-current" />
            </DropdownMenuItemIndicatorPrimitive>
        </span>
        <slot />
    </DropdownMenuRadioItemPrimitive>
</template>
