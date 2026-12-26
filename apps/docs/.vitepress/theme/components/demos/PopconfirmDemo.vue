<script setup lang="ts">
import PopconfirmBasic from '@/examples/PopconfirmBasic.vue'
import PopconfirmBasicEn from '@/examples/PopconfirmBasicEn.vue'
import PopconfirmCustom from '@/examples/PopconfirmCustom.vue'
import PopconfirmCustomEn from '@/examples/PopconfirmCustomEn.vue'
import PopconfirmDestructive from '@/examples/PopconfirmDestructive.vue'
import PopconfirmDestructiveEn from '@/examples/PopconfirmDestructiveEn.vue'
import { useI18n } from '@/theme/lib/i18n'

const { isEn } = useI18n()
</script>

<template>
    <div class="grid w-full min-w-0 gap-x-4 gap-y-6 sm:grid-cols-3">
        <component :is="isEn ? PopconfirmBasicEn : PopconfirmBasic" />
        <component :is="isEn ? PopconfirmCustomEn : PopconfirmCustom" />
        <component :is="isEn ? PopconfirmDestructiveEn : PopconfirmDestructive" />
    </div>
</template>
