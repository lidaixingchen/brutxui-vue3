<script setup lang="ts">
import { ref } from 'vue'
import { Toggle } from 'brutx-ui-vue'
import { Bold, Italic, Underline } from '@lucide/vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const boldPressed = ref(false)
const italicPressed = ref(false)
const outlinePressed = ref(false)
</script>

<template>
    <div class="min-w-0 max-w-full space-y-6 wrap-anywhere">
        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('默认变体', 'Default') }}</p>
            <div class="flex flex-wrap gap-2">
                <Toggle v-model="boldPressed" :aria-label="text('加粗', 'Bold')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </Toggle>
                <Toggle v-model="italicPressed" :aria-label="text('斜体', 'Italic')">
                    <Italic class="h-4 w-4" aria-hidden="true" />
                </Toggle>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('轮廓变体', 'Outline') }}</p>
            <div class="flex flex-wrap gap-2">
                <Toggle v-model="outlinePressed" variant="outline" :aria-label="text('下划线', 'Underline')">
                    <Underline class="h-4 w-4" aria-hidden="true" />
                </Toggle>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('尺寸', 'Sizes') }}</p>
            <div class="flex flex-wrap items-center gap-2">
                <Toggle size="sm" :aria-label="text('小号加粗', 'Bold, small')">
                    <Bold class="h-3 w-3" aria-hidden="true" />
                </Toggle>
                <Toggle size="default" :aria-label="text('默认加粗', 'Bold, default size')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </Toggle>
                <Toggle size="lg" :aria-label="text('大号加粗', 'Bold, large')">
                    <Bold class="h-5 w-5" aria-hidden="true" />
                </Toggle>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('禁用', 'Disabled') }}</p>
            <div class="flex flex-wrap items-center gap-2">
                <Toggle disabled :aria-label="text('加粗', 'Bold')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </Toggle>
                <Toggle disabled :model-value="true" :aria-label="text('斜体', 'Italic')">
                    <Italic class="h-4 w-4" aria-hidden="true" />
                </Toggle>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('加载中', 'Loading') }}</p>
            <div class="flex flex-wrap items-center gap-2">
                <Toggle loading :aria-label="text('加粗', 'Bold')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </Toggle>
                <Toggle loading :model-value="true" variant="outline" :aria-label="text('斜体', 'Italic')">
                    <Italic class="h-4 w-4" aria-hidden="true" />
                </Toggle>
            </div>
        </div>
    </div>
</template>
