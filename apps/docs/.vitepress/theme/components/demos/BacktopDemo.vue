<script setup lang="ts">
import { useId } from 'vue'
import { Backtop } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const targetId = useId()
const VISIBILITY_HEIGHT = 100
const BUTTON_INSET = 20
const ROW_COUNT = 20
</script>

<template>
    <div class="w-full min-w-0 space-y-3 wrap-anywhere">
        <p class="text-sm font-bold">
            {{ text(`向下滚动 ${VISIBILITY_HEIGHT} 像素后，激活右下角按钮即可返回列表顶部。`, `Scroll down ${VISIBILITY_HEIGHT} pixels, then use the button in the lower right to return to the top of this list.`) }}
        </p>
        <div class="relative">
            <div
                :id="targetId"
                role="region"
                :aria-label="text('滚动示例列表', 'Scrollable sample list')"
                tabindex="0"
                class="h-60 space-y-3 overflow-y-auto rounded-brutal border-3 border-brutal bg-brutal-muted/30 p-3 focus-visible:ring-2 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden"
            >
                <p v-for="row in ROW_COUNT" :key="row" class="text-sm font-bold">{{ text(`第 ${row} 项`, `Item ${row}`) }}</p>
            </div>
            <Backtop :target="`#${targetId}`" :visibility-height="VISIBILITY_HEIGHT" :right="BUTTON_INSET" :bottom="BUTTON_INSET" />
        </div>
    </div>
</template>
