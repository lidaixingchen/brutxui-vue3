<script setup lang="ts">
import { useId } from 'vue'
import { Progress } from 'brutx-ui-vue'

const pendingLabelId = useId()
const percentageLabelId = useId()
const patternLabelId = useId()
</script>

<template>
    <div class="flex flex-col gap-4 w-full max-w-sm">
        <Progress :model-value="70" aria-label="默认进度条" />
        <Progress :model-value="45" variant="secondary" aria-label="次要色进度条" />
        <Progress :model-value="30" variant="danger" size="sm" aria-label="危险色小型进度条" />

        <div class="space-y-2 pt-2">
            <p :id="pendingLabelId" class="text-sm font-bold tracking-wide">不确定状态</p>
            <Progress :aria-labelledby="pendingLabelId" indeterminate />
        </div>

        <div class="space-y-2">
            <p :id="percentageLabelId" class="text-sm font-bold tracking-wide">显示百分比标签</p>
            <Progress :model-value="65" :aria-labelledby="percentageLabelId" show-label />
        </div>

        <div class="space-y-2">
            <p :id="patternLabelId" class="text-sm font-bold tracking-wide">警戒斜纹（pattern）</p>
            <Progress :model-value="55" :aria-labelledby="patternLabelId" pattern="hazard" />
        </div>
    </div>
</template>
