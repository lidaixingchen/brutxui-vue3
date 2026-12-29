<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem, type ComponentProps } from 'brutx-ui-vue'
import { Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight } from '@lucide/vue'
import { useI18n } from '@/theme/lib/i18n'

type ToggleGroupValue = ComponentProps<typeof ToggleGroup>['modelValue']

const { text } = useI18n()
const singleValue = ref<ToggleGroupValue>('left')
const multipleValue = ref<ToggleGroupValue>([])
const outlineValue = ref<ToggleGroupValue>('bold')
const smValue = ref<ToggleGroupValue>('bold')
const lgValue = ref<ToggleGroupValue>('bold')
const horizontalValue = ref<ToggleGroupValue>([])
const verticalValue = ref<ToggleGroupValue>([])
</script>

<template>
    <div class="min-w-0 max-w-full space-y-6 wrap-anywhere">
        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('单选', 'Single selection') }}</p>
            <ToggleGroup v-model="singleValue" :aria-label="text('段落对齐', 'Paragraph alignment')" type="single" variant="default">
                <ToggleGroupItem value="left" :aria-label="text('左对齐', 'Align left')">
                    <AlignLeft class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="center" :aria-label="text('居中对齐', 'Align center')">
                    <AlignCenter class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="right" :aria-label="text('右对齐', 'Align right')">
                    <AlignRight class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
            </ToggleGroup>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('多选', 'Multiple selection') }}</p>
            <ToggleGroup v-model="multipleValue" :aria-label="text('文本格式', 'Text formatting')" type="multiple" variant="default">
                <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                    <Italic class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="underline" :aria-label="text('下划线', 'Underline')">
                    <Underline class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
            </ToggleGroup>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('轮廓变体', 'Outline') }}</p>
            <ToggleGroup v-model="outlineValue" :aria-label="text('轮廓按钮格式', 'Formatting with outlined buttons')" type="single" variant="outline">
                <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                    <Italic class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="underline" :aria-label="text('下划线', 'Underline')">
                    <Underline class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
            </ToggleGroup>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('尺寸', 'Sizes') }}</p>
            <div class="flex flex-wrap items-center gap-4">
                <ToggleGroup v-model="smValue" :aria-label="text('小号格式按钮', 'Small formatting buttons')" type="single" size="sm">
                    <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                        <Bold class="h-3 w-3" aria-hidden="true" />
                    </ToggleGroupItem>
                    <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                        <Italic class="h-3 w-3" aria-hidden="true" />
                    </ToggleGroupItem>
                </ToggleGroup>
                <ToggleGroup v-model="lgValue" :aria-label="text('大号格式按钮', 'Large formatting buttons')" type="single" size="lg">
                    <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                        <Bold class="h-5 w-5" aria-hidden="true" />
                    </ToggleGroupItem>
                    <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                        <Italic class="h-5 w-5" aria-hidden="true" />
                    </ToggleGroupItem>
                </ToggleGroup>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('方向', 'Orientation') }}</p>
            <div class="flex flex-wrap items-start gap-8">
                <div class="min-w-0 max-w-full space-y-1">
                    <span class="text-xs font-bold">{{ text('水平', 'Horizontal') }}</span>
                    <ToggleGroup v-model="horizontalValue" :aria-label="text('横向格式按钮', 'Horizontal formatting')" type="multiple" orientation="horizontal">
                        <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                            <Bold class="h-4 w-4" aria-hidden="true" />
                        </ToggleGroupItem>
                        <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                            <Italic class="h-4 w-4" aria-hidden="true" />
                        </ToggleGroupItem>
                        <ToggleGroupItem value="underline" :aria-label="text('下划线', 'Underline')">
                            <Underline class="h-4 w-4" aria-hidden="true" />
                        </ToggleGroupItem>
                    </ToggleGroup>
                </div>
                <div class="min-w-0 max-w-full space-y-1">
                    <span class="text-xs font-bold">{{ text('垂直', 'Vertical') }}</span>
                    <ToggleGroup v-model="verticalValue" :aria-label="text('纵向格式按钮', 'Vertical formatting')" type="multiple" orientation="vertical">
                        <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                            <Bold class="h-4 w-4" aria-hidden="true" />
                        </ToggleGroupItem>
                        <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                            <Italic class="h-4 w-4" aria-hidden="true" />
                        </ToggleGroupItem>
                        <ToggleGroupItem value="underline" :aria-label="text('下划线', 'Underline')">
                            <Underline class="h-4 w-4" aria-hidden="true" />
                        </ToggleGroupItem>
                    </ToggleGroup>
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('禁用', 'Disabled') }}</p>
            <ToggleGroup :aria-label="text('禁用的格式按钮', 'Disabled formatting')" type="single" model-value="bold" disabled>
                <ToggleGroupItem value="bold" :aria-label="text('加粗', 'Bold')">
                    <Bold class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="italic" :aria-label="text('斜体', 'Italic')">
                    <Italic class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
                <ToggleGroupItem value="underline" :aria-label="text('下划线', 'Underline')">
                    <Underline class="h-4 w-4" aria-hidden="true" />
                </ToggleGroupItem>
            </ToggleGroup>
        </div>
    </div>
</template>
