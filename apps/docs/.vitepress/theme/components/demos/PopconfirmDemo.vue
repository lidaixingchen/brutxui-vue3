<script setup lang="ts">
import PopconfirmBasic from '../../../examples/PopconfirmBasic.vue'
import PopconfirmBasicEn from '../../../examples/PopconfirmBasicEn.vue'
import PopconfirmCustom from '../../../examples/PopconfirmCustom.vue'
import PopconfirmCustomEn from '../../../examples/PopconfirmCustomEn.vue'
import PopconfirmDestructive from '../../../examples/PopconfirmDestructive.vue'
import PopconfirmDestructiveEn from '../../../examples/PopconfirmDestructiveEn.vue'
import { useI18n } from '../../lib/i18n'

const { isEn } = useI18n()
</script>

<template>
    <div class="flex flex-wrap items-center gap-6 p-4">
        <component :is="isEn ? PopconfirmBasicEn : PopconfirmBasic" />
        <component :is="isEn ? PopconfirmCustomEn : PopconfirmCustom" />
        <component :is="isEn ? PopconfirmDestructiveEn : PopconfirmDestructive" />
    </div>
</template>
