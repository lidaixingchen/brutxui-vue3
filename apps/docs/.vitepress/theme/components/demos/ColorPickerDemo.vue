<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, ColorPicker } from 'brutx-ui-vue'

const hexColor = ref<string | null>('#EF476F')
const rgbColor = ref<string | null>('rgb(239, 71, 111)')
const hslColor = ref<string | null>('hsl(165, 94%, 43%)')
const alphaColor = ref<string | null>('#4A90D9')
const presetColor = ref<string | null>(null)
const sizeColor = ref<string | null>('#EF476F')
const disabledColor = ref<string | null>('#EF476F')

const programmableColor = ref<string | null>('#06D6A0')
const pickerRef = ref<InstanceType<typeof ColorPicker> | null>(null)
const rgbLabelId = useId()
const hslLabelId = useId()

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
            <p class="text-sm font-bold tracking-wide">基础用法（HEX）</p>
            <div class="flex flex-wrap items-center gap-3">
                <ColorPicker v-model="hexColor" :clearable="true" />
                <span class="text-xs font-bold text-brutal-muted-foreground">{{ hexColor ?? '未选择' }}</span>
            </div>
        </div>

        <div class="@container space-y-2">
            <p class="text-sm font-bold tracking-wide">颜色格式</p>
            <div class="grid gap-4 @lg:grid-cols-2">
                <div class="min-w-0 space-y-1">
                    <span :id="rgbLabelId" class="text-xs font-bold">RGB</span>
                    <ColorPicker v-model="rgbColor" format="rgb" :aria-labelledby="rgbLabelId" />
                </div>
                <div class="min-w-0 space-y-1">
                    <span :id="hslLabelId" class="text-xs font-bold">HSL</span>
                    <ColorPicker v-model="hslColor" format="hsl" :aria-labelledby="hslLabelId" />
                </div>
            </div>
            <p class="text-xs text-brutal-muted-foreground">
                颜色选择器会填满容器。请为它分配可用宽度，例如使用网格列，在窄容器中分行显示。
            </p>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">透明度通道（showAlpha）</p>
            <div class="flex flex-wrap items-center gap-3">
                <ColorPicker v-model="alphaColor" :show-alpha="true" :clearable="true" />
                <span class="text-xs font-bold text-brutal-muted-foreground">{{ alphaColor ?? '未选择' }}</span>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">自定义预设颜色</p>
            <ColorPicker
                v-model="presetColor"
                :presets="presets"
                :show-presets="true"
                :show-history="false"
            />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">尺寸</p>
            <div class="flex flex-wrap items-center gap-3">
                <ColorPicker v-model="sizeColor" size="sm" />
                <ColorPicker v-model="sizeColor" size="default" />
                <ColorPicker v-model="sizeColor" size="lg" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">禁用状态</p>
            <ColorPicker v-model="disabledColor" disabled />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">程序化控制（通过 ref 打开面板）</p>
            <p class="text-xs opacity-70 leading-relaxed">
                通过 <span class="font-mono font-black">pickerRef.open</span> 可在外部按钮中打开或关闭颜色面板。
            </p>
            <div class="flex flex-wrap items-center gap-3">
                <ColorPicker ref="pickerRef" v-model="programmableColor" :clearable="true" />
                <Button
                    variant="primary"
                    size="sm"
                    @click="pickerRef && (pickerRef.open = true)"
                >
                    打开面板
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    @click="pickerRef && (pickerRef.open = false)"
                >
                    关闭面板
                </Button>
            </div>
        </div>
    </div>
</template>
