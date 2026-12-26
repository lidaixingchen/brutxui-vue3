<script setup lang="ts">
import { useI18n } from '@/theme/lib/i18n'
import { ColorModeSwitcher } from 'brutx-ui-vue'

const { text } = useI18n()
</script>

<template>
    <div class="space-y-6">
        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('图标模式（默认）', 'Icon') }}</p>
            <ColorModeSwitcher />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('按钮模式', 'Button') }}</p>
            <ColorModeSwitcher display="button" />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('选择模式', 'Select menu') }}</p>
            <ColorModeSwitcher display="select" />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('不包含系统选项', 'Light and dark only') }}</p>
            <ColorModeSwitcher display="button" :show-system="false" />
        </div>
    </div>
</template>
