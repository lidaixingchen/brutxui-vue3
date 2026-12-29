<script setup lang="ts">
import { computed } from 'vue'
import { DropdownMenuItem as DropdownMenuItemPrimitive } from 'reka-ui'
import { dropdownMenuItemAttrs } from './dropdown-menu-variants'

interface DropdownMenuItemProps {
    inset?: boolean
    dataTone?: 'danger'
    disabled?: boolean
    textValue?: string
    closeOnSelect?: boolean
    class?: string
}

const props = withDefaults(defineProps<DropdownMenuItemProps>(), {
    inset: false,
    dataTone: undefined,
    disabled: false,
    textValue: undefined,
    closeOnSelect: undefined,
    class: undefined,
})

const emit = defineEmits<{
    select: [event: Event]
}>()

const itemAttrs = computed(() => dropdownMenuItemAttrs(props, props.inset))

function handleSelect(event: Event) {
    if (props.closeOnSelect === false) event.preventDefault()
    emit('select', event)
}
</script>

<template>
    <DropdownMenuItemPrimitive
        v-bind="itemAttrs"
        :disabled="disabled"
        :text-value="textValue"
        @select="handleSelect"
    >
        <slot />
    </DropdownMenuItemPrimitive>
</template>
