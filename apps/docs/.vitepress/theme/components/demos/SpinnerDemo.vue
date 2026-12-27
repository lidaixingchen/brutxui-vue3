<script setup lang="ts">
import { Spinner, BlockSpinner, BarsSpinner, DotsSpinner } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
</script>

<template>
    <div class="w-full min-w-0 space-y-8 wrap-anywhere">
        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('加载器类型', 'Spinner styles') }}</p>
            <div class="flex flex-wrap items-center gap-8">
                <div class="flex flex-col items-center gap-2">
                    <Spinner />
                    <span class="text-xs font-bold">{{ text('旋转', 'Ring') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <BlockSpinner />
                    <span class="text-xs font-bold">{{ text('方块', 'Blocks') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <BarsSpinner />
                    <span class="text-xs font-bold">{{ text('条形', 'Bars') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <DotsSpinner />
                    <span class="text-xs font-bold">{{ text('圆点', 'Dots') }}</span>
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('加载器尺寸', 'Spinner sizes') }}</p>
            <div class="flex flex-wrap items-end gap-6">
                <div class="flex flex-col items-center gap-2">
                    <Spinner size="sm" />
                    <span class="text-xs font-bold">{{ text('小', 'Small') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <Spinner size="default" />
                    <span class="text-xs font-bold">{{ text('默认', 'Default') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <Spinner size="lg" />
                    <span class="text-xs font-bold">{{ text('大', 'Large') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <Spinner size="xl" />
                    <span class="text-xs font-bold">{{ text('超大', 'XL') }}</span>
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('加载器变体', 'Spinner colors') }}</p>
            <div class="flex flex-wrap items-end gap-6">
                <div class="flex flex-col items-center gap-2">
                    <Spinner variant="default" />
                    <span class="text-xs font-bold">{{ text('默认', 'Default') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <Spinner variant="primary" />
                    <span class="text-xs font-bold">{{ text('主要', 'Primary') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <Spinner variant="secondary" />
                    <span class="text-xs font-bold">{{ text('次要', 'Secondary') }}</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <Spinner variant="accent" />
                    <span class="text-xs font-bold">{{ text('强调', 'Accent') }}</span>
                </div>
            </div>
        </div>
    </div>
</template>
