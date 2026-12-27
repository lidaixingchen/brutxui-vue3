<script setup lang="ts">
import { computed, reactive, ref, useId } from 'vue'
import { CopyToClipboard, Slider, ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'
import { BrutalShape, getShapeCategory, SHAPE_NAMES, type ShapeCategory } from 'brutx-ui-vue/brutal-shape'
import { Check, Copy, X } from '@lucide/vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const strokeId = useId()
const category = ref<ShapeCategory>('burst')
const categories = computed(() => [
    { value: 'burst', label: text('多角星', 'Stars') },
    { value: 'seal', label: text('图章', 'Seals') },
    { value: 'crosshair', label: text('标记', 'Targets') },
    { value: 'pixel', label: text('像素', 'Pixels') },
    { value: 'glyph', label: text('符号', 'Symbols') },
] as const)
const choices = computed(() => SHAPE_NAMES.filter(name => getShapeCategory(name) === category.value))
const picks = reactive<Partial<Record<ShapeCategory, string>>>({ burst: 'star-8' })
const current = computed(() => picks[category.value] ?? choices.value[0]!)
function select(value: string | string[]) {
    if (typeof value === 'string' && value) picks[category.value] = value
}
const DEFAULT_STROKE = 3
const MAX_STROKE = 12
const stroke = ref([DEFAULT_STROKE])
const width = computed(() => stroke.value[0] ?? DEFAULT_STROKE)
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-lg grid-cols-1 gap-5 wrap-anywhere">
        <div class="grid grid-cols-1 rounded-brutal border-3 border-brutal bg-brutal-bg text-brutal-fg shadow-brutal">
            <div class="flex items-center justify-center rounded-t-brutal bg-brutal-secondary p-4">
                <BrutalShape :name="current" :size="128" :stroke-width="width" stroke="var(--brutal-secondary-foreground)" />
            </div>
            <div class="flex items-center justify-between gap-2 border-t-3 border-brutal px-3 py-2">
                <span class="font-mono font-black" role="status">{{ current }}</span>
                <CopyToClipboard
                    v-slot="{ copied, failed }" :text="current" class="shrink-0"
                    :aria-label="text('复制图腾名称', 'Copy shape name')"
                >
                    <component :is="failed ? X : copied ? Check : Copy" aria-hidden="true" class="size-5" />
                </CopyToClipboard>
            </div>
        </div>
        <div class="space-y-2">
            <div class="flex items-center justify-between gap-2 font-bold">
                <p :id="strokeId">{{ text('描边宽度', 'Stroke width') }}</p>
                <span class="font-mono tabular-nums">{{ width }}</span>
            </div>
            <Slider v-model="stroke" :aria-labelledby="strokeId" :min="1" :max="MAX_STROKE" />
        </div>
        <DemoChoices v-model="category" :label="text('分类', 'Category')" :options="categories" />
        <ToggleGroup
            :model-value="current" :aria-label="text('图腾', 'Shape')" class="justify-start gap-3"
            @update:model-value="select"
        >
            <ToggleGroupItem v-for="name in choices" :key="name" :value="name" :aria-label="name" class="size-12 p-1">
                <BrutalShape :name="name" :size="32" stroke="currentColor" />
            </ToggleGroupItem>
        </ToggleGroup>
    </div>
</template>
