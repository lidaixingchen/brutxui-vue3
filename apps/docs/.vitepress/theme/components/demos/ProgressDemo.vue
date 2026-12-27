<script setup lang="ts">
import { useId } from 'vue'
import { Progress } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()

const pendingLabelId = useId()
const percentageLabelId = useId()
const patternLabelId = useId()
</script>

<template>
    <div class="flex flex-col gap-4 w-full max-w-sm">
        <Progress :model-value="70" :aria-label="text('默认进度条', 'Default progress')" />
        <Progress :model-value="45" variant="secondary" :aria-label="text('次要色进度条', 'Secondary progress')" />
        <Progress :model-value="30" variant="danger" size="sm" :aria-label="text('危险色小型进度条', 'Small danger indicator')" />

        <div class="space-y-2 pt-2">
            <p :id="pendingLabelId" class="text-sm font-bold tracking-wide">{{ text('不确定状态', 'Indeterminate') }}</p>
            <Progress :aria-labelledby="pendingLabelId" indeterminate />
        </div>

        <div class="space-y-2">
            <p :id="percentageLabelId" class="text-sm font-bold tracking-wide">{{ text('显示百分比标签', 'Percentage label') }}</p>
            <Progress :model-value="65" :aria-labelledby="percentageLabelId" show-label />
        </div>

        <div class="space-y-2">
            <p :id="patternLabelId" class="text-sm font-bold tracking-wide">{{ text('警戒斜纹（pattern）', 'Hazard stripes') }}</p>
            <Progress :model-value="55" :aria-labelledby="patternLabelId" pattern="hazard" />
        </div>
    </div>
</template>
