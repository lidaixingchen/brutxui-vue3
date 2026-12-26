<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button, ColorPicker } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const id = useId()
const hexColor = ref<string | null>('#EF476F')
const rgbColor = ref<string | null>('rgb(239, 71, 111)')
const hslColor = ref<string | null>('hsl(165, 94%, 43%)')
const alphaColor = ref<string | null>('#4A90D999')
const presetColor = ref<string | null>(null)
const sizeColor = ref<string | null>('#EF476F')
const disabledColor = ref<string | null>('#EF476F')

const programmableColor = ref<string | null>('#06D6A0')
const pickerRef = ref<InstanceType<typeof ColorPicker> | null>(null)
const sizes = computed(() => [
    { size: 'sm', label: text('小号', 'Small') },
    { size: 'default', label: text('默认', 'Default') },
    { size: 'lg', label: text('大号', 'Large') },
] as const)

function setPanelOpen(open: boolean) {
    if (pickerRef.value) pickerRef.value.open = open
}

const presets = [
    '#EF476F',
    '#FFD166',
    '#06D6A0',
    '#118AB2',
    '#073B4C',
    '#7FB069',
]
</script>

<template>
    <div class="w-full min-w-0 space-y-6">
        <div class="space-y-2">
            <p :id="`${id}-hex`" class="text-sm font-bold tracking-wide">{{ text('基础颜色（HEX）', 'Base color (HEX)') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <ColorPicker v-model="hexColor" clearable :aria-labelledby="`${id}-hex`" />
                <span class="text-xs font-bold text-brutal-muted-foreground">{{ text('当前值', 'Value') }} · {{ hexColor ?? text('未选择', 'No color selected') }}</span>
            </div>
        </div>

        <div class="@container space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('颜色格式', 'Color formats') }}</p>
            <div class="grid gap-4 @lg:grid-cols-2">
                <div class="min-w-0 space-y-1">
                    <span :id="`${id}-rgb`" class="text-xs font-bold">RGB</span>
                    <ColorPicker v-model="rgbColor" format="rgb" :aria-labelledby="`${id}-rgb`" />
                </div>
                <div class="min-w-0 space-y-1">
                    <span :id="`${id}-hsl`" class="text-xs font-bold">HSL</span>
                    <ColorPicker v-model="hslColor" format="hsl" :aria-labelledby="`${id}-hsl`" />
                </div>
            </div>
            <p class="text-xs text-brutal-muted-foreground">
                {{ text('选择器会填满所在列。列宽不足时，色值移到色块下方。', 'Each picker fills its column. The value moves below the swatch in narrow columns.') }}
            </p>
        </div>

        <div class="space-y-2">
            <p :id="`${id}-alpha`" class="text-sm font-bold tracking-wide">{{ text('透明度通道', 'Alpha channel') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <ColorPicker v-model="alphaColor" show-alpha clearable :aria-labelledby="`${id}-alpha`" />
                <span class="text-xs font-bold text-brutal-muted-foreground">{{ text('当前值', 'Value') }} · {{ alphaColor ?? text('未选择', 'No color selected') }}</span>
            </div>
        </div>

        <div class="space-y-2">
            <p :id="`${id}-presets`" class="text-sm font-bold tracking-wide">{{ text('自定义预设色', 'Custom presets') }}</p>
            <ColorPicker
                v-model="presetColor"
                :aria-labelledby="`${id}-presets`"
                :presets="presets"
                :show-presets="true"
                :show-history="false"
            />
        </div>

        <div class="@container space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('同一颜色的三种尺寸', 'One color in three sizes') }}</p>
            <div class="grid gap-4 @lg:grid-cols-3">
                <div v-for="item in sizes" :key="item.size" class="min-w-0 space-y-1">
                    <span :id="`${id}-${item.size}`" class="text-xs font-bold">{{ item.label }}</span>
                    <ColorPicker v-model="sizeColor" :size="item.size" :aria-labelledby="`${id}-${item.size}`" />
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p :id="`${id}-disabled`" class="text-sm font-bold tracking-wide">{{ text('禁用状态', 'Disabled picker') }}</p>
            <ColorPicker v-model="disabledColor" disabled :aria-labelledby="`${id}-disabled`" />
        </div>

        <div class="@container space-y-2">
            <p :id="`${id}-programmatic`" class="text-sm font-bold tracking-wide">{{ text('外部按钮控制', 'External controls') }}</p>
            <p class="text-xs leading-relaxed text-brutal-muted-foreground">
                {{ text('用', 'Use') }}
                <span class="font-mono font-black">pickerRef.open</span>
                {{ text('从选择器外打开或关闭面板。', 'to open or close the panel from outside the picker.') }}
            </p>
            <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <ColorPicker ref="pickerRef" v-model="programmableColor" clearable class="h-full" :aria-labelledby="`${id}-programmatic`" />
                <div class="grid gap-2 @sm:grid-cols-2">
                    <Button variant="primary" size="sm" class="px-2" :disabled="pickerRef?.open" aria-haspopup="dialog" @click="setPanelOpen(true)">
                        {{ text('打开', 'Open') }}
                    </Button>
                    <Button variant="outline" size="sm" class="px-2" :disabled="!pickerRef?.open" @click="setPanelOpen(false)">
                        {{ text('关闭', 'Close') }}
                    </Button>
                </div>
            </div>
        </div>
    </div>
</template>
