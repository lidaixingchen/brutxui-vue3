<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useHorizontalOverflow } from '@/lib/horizontal-overflow'
import { revealKeyboardFocus } from '@/lib/focus-visibility'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { useLocale } from '@/composables/useLocale'
import { tableVariants } from './table-variants'

interface TableProps extends /* @vue-ignore */ Pick<ElementLabelAttributes, 'aria-label'> {
    class?: string
    /** 无障碍标签 */
    ariaLabel?: string
}

const props = defineProps<TableProps>()
const { t } = useLocale()
const viewport = useTemplateRef('viewport')
const hasOverflow = useHorizontalOverflow(viewport)
const viewportClasses = computed(() => cn('relative w-full min-w-0 overflow-x-auto', FOCUS_RING_CLASSES))

const classes = computed(() =>
    cn(tableVariants(), props.class)
)
</script>

<template>
    <div
        ref="viewport"
        :class="viewportClasses"
        :role="hasOverflow ? 'group' : undefined"
        :aria-label="hasOverflow ? ariaLabel || t('dataTable.label') : undefined"
        :tabindex="hasOverflow ? 0 : undefined"
        @focus="revealKeyboardFocus"
    >
        <table :class="classes" :aria-label="ariaLabel">
            <slot />
        </table>
    </div>
</template>
