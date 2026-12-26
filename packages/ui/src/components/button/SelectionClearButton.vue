<script setup lang="ts">
import { X } from '@lucide/vue'
import { clearableButtonClasses } from '@/lib/clearable-trigger-variants'
import Button from './Button.vue'
</script>

<template>
    <Button type="button" size="icon" variant="ghost" class="border-0 transition-colors" :class="clearableButtonClasses">
        <X class="size-3.5 stroke-3" aria-hidden="true" />
    </Button>
</template>
