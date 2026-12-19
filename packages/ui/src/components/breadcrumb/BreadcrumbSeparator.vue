<script setup lang="ts">
import { computed, inject } from 'vue'
import { cn } from '@/lib/utils'
import { breadcrumbPartTag } from './breadcrumb-key'
import { breadcrumbSeparatorVariants } from './breadcrumb-variants'

interface BreadcrumbSeparatorProps {
    class?: string
}

const props = withDefaults(defineProps<BreadcrumbSeparatorProps>(), {
    class: undefined,
})

const tag = inject(breadcrumbPartTag, 'li')
const classes = computed(() =>
    cn(breadcrumbSeparatorVariants(), props.class)
)
</script>

<template>
    <component
        :is="tag"
        aria-hidden="true"
        data-brutx-breadcrumb-separator
        :class="classes"
    >
        <slot>/</slot>
    </component>
</template>
