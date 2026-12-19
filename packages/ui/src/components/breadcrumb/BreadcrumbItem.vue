<script setup lang="ts">
import { computed, inject } from 'vue'
import { cn } from '@/lib/utils'
import { breadcrumbPartTag } from './breadcrumb-key'
import { breadcrumbItemVariants } from './breadcrumb-variants'

interface BreadcrumbItemProps {
    class?: string
}

const props = withDefaults(defineProps<BreadcrumbItemProps>(), {
    class: undefined,
})

const tag = inject(breadcrumbPartTag, 'li')
const itemClasses = breadcrumbItemVariants()

const classes = computed(() =>
    cn(itemClasses, props.class)
)
</script>

<template>
    <component :is="tag" :class="classes">
        <slot />
    </component>
</template>
