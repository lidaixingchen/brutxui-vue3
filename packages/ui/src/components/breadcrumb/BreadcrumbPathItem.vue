<script setup lang="ts">
import { provide } from 'vue'
import { breadcrumbPartTag } from './breadcrumb-key'

provide(breadcrumbPartTag, 'span')
</script>

<template>
    <li class="inline-flex min-w-0 max-w-full items-center">
        <slot />
    </li>
</template>
