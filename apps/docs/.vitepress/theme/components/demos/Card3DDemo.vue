<script setup lang="ts">
import { computed, ref } from 'vue'
import { Card3D } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const selected = ref<string>()
const workshops = computed(() => [
    { id: 'type', title: text('活字排版', 'Letterpress'), variant: 'primary', shadow: 'default' },
    { id: 'ink', title: text('丝网印刷', 'Screen printing'), variant: 'accent', shadow: 'lg' },
    { id: 'book', title: text('手工装帧', 'Bookbinding'), variant: 'muted', shadow: 'xl' },
] as const)
const featuredRotation = 20
const featuredScale = 1.1
</script>

<template>
    <div class="@container mx-auto grid w-full min-w-0 max-w-md gap-5 wrap-anywhere">
        <Card3D :max-rotation="featuredRotation" :scale="featuredScale">
            <div class="space-y-2 p-4 @sm:p-6">
                <h3 class="text-xl font-black">{{ text('印刷工坊', 'Print studio') }}</h3>
                <p class="text-sm font-medium">
                    {{ text('移动鼠标体验偏转。点按下方场次或用键盘选择，再次激活即可取消。', 'Move the pointer to tilt a card. Tap or use the keyboard to choose a session. Activate it again to clear it.') }}
                </p>
            </div>
        </Card3D>
        <Card3D
            v-for="workshop in workshops"
            :key="workshop.id"
            :variant="workshop.variant"
            :shadow="workshop.shadow"
            :aria-label="workshop.title"
            :aria-pressed="selected === workshop.id"
            clickable
            @click="selected = selected === workshop.id ? undefined : workshop.id"
        >
            <div class="flex flex-wrap items-center justify-between gap-3 p-3 @sm:p-6">
                <div class="grid min-w-0 gap-1">
                    <span class="font-mono text-xs font-bold">{{ workshop.variant }} / {{ workshop.shadow }}</span>
                    <span class="text-base font-black @sm:text-lg">{{ workshop.title }}</span>
                </div>
                <span class="border-2 border-current px-2 py-1 text-sm font-bold">
                    {{ selected === workshop.id ? text('✓ 已选', '✓ Selected') : text('选择', 'Select') }}
                </span>
            </div>
        </Card3D>
        <Card3D disabled variant="muted">
            <div class="space-y-1 p-4 @sm:p-6">
                <h3 class="font-black">{{ text('木刻版画 · 已满员', 'Woodcuts · Full') }}</h3>
                <p class="text-sm">{{ text('此卡片已停用偏转。', 'Tilt is disabled for this card.') }}</p>
            </div>
        </Card3D>
    </div>
</template>
