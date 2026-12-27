<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Input, Slider, Switch, Watermark } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const angleId = useId()
const ANGLE_LIMIT = 90
const INITIAL_ANGLE = -25
const ANGLE_STEP = 5
const mark = ref<string>()
const content = computed({
    get: () => mark.value ?? text('校样', 'PROOF'),
    set: (value: string) => { mark.value = value },
})
const seal = ref(false)
const rotation = ref([INITIAL_ANGLE])
const angle = computed(() => rotation.value[0] ?? INITIAL_ANGLE)
const angleText = (value: number) => `${value}°`
const printFont = { fontSize: 18, fontWeight: 'bold' } as const
const tileGap: [number, number] = [32, 40]
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-md grid-cols-1 gap-5 wrap-anywhere">
        <div class="rounded-brutal border-3 border-brutal bg-brutal-bg text-brutal-fg shadow-brutal">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b-3 border-brutal bg-brutal-secondary px-4 py-3 font-black text-brutal-secondary-foreground">
                <h3>{{ text('印刷校样', 'Print proof') }}</h3>
                <span class="font-mono">#024</span>
            </div>
            <Watermark :content="content" :seal="seal" :rotate="angle" :font="printFont" :gap="tileGap">
                <div class="flex min-h-48 flex-col items-center justify-center gap-2 p-4 text-center">
                    <p class="text-3xl font-black leading-tight tracking-tight">{{ text('城市夜行', 'Night Ride') }}</p>
                    <p class="text-sm font-bold">{{ text('A3 海报 · 双色套印', 'A3 poster · Two colors') }}</p>
                </div>
            </Watermark>
        </div>

        <DemoField v-slot="{ id }" :label="text('水印文字', 'Watermark text')">
            <Input :id="id" v-model="content" :placeholder="text('输入文字添加水印', 'Type to add a watermark')" />
        </DemoField>
        <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
                <p :id="angleId">{{ text('旋转角度', 'Rotation') }}</p>
                <span class="font-mono tabular-nums">{{ angleText(angle) }}</span>
            </div>
            <Slider
                v-model="rotation" :aria-labelledby="angleId" :get-value-text="angleText"
                :min="-ANGLE_LIMIT" :max="ANGLE_LIMIT" :step="ANGLE_STEP"
            />
        </div>
        <DemoField v-slot="{ id }" inline :label="text('添加印章', 'Add seal')">
            <Switch :id="id" v-model="seal" />
        </DemoField>
    </div>
</template>
