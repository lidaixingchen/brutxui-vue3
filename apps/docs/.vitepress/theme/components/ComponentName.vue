<script setup lang="ts">
import { componentWords } from '../../component-words'

defineProps<{ name: string }>()
</script>

<template>
    <template v-for="(word, index) in componentWords(name)" :key="index"><wbr v-if="index">{{ word }}</template>
</template>
