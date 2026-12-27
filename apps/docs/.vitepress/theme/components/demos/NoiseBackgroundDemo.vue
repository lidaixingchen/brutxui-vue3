<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { BrutalShape, NoiseBackground, Slider, Switch } from 'brutx-ui-vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const labelId = useId()
const type = ref<'fractalNoise' | 'turbulence'>('fractalNoise')
const animated = ref(false)
const FULL_PERCENT = 100
const DEFAULT_OPACITY = 55
const OPACITY_STEP = 5
const CYCLE_SECONDS = 6
const frequency = { fractalNoise: 0.52, turbulence: 0.045 } as const
const amplitude = { fractalNoise: 0.14, turbulence: 0.02 } as const
const opacity = ref([DEFAULT_OPACITY])
const percent = computed(() => opacity.value[0] ?? DEFAULT_OPACITY)
const opacityText = (value: number) => `${value}%`
const textures = computed(() => [
    { value: 'fractalNoise', label: text('分形噪声', 'Fractal noise') },
    { value: 'turbulence', label: text('湍流', 'Turbulence') },
] as const)
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-lg grid-cols-1 gap-5 wrap-anywhere">
        <NoiseBackground
            rounded="default" :type="type" :frequency="frequency[type]" :opacity="percent / FULL_PERCENT"
            :animated="animated" :animation-range="amplitude[type]" :animation-duration="CYCLE_SECONDS"
            class="border-3 border-brutal bg-brutal-primary text-brutal-primary-foreground shadow-brutal"
        >
            <div class="flex min-h-48 flex-wrap items-end justify-between gap-3 p-4">
                <BrutalShape name="star-8" size="6rem" class="self-start" color="var(--brutal-accent)" stroke="var(--brutal-border-color)" />
                <div class="min-w-0 border-3 border-brutal bg-brutal-bg px-3 py-2 text-brutal-fg">
                    <p class="text-xs font-bold uppercase tracking-wider">{{ text('纸张样本', 'Paper stock') }}</p>
                    <p class="text-2xl font-black leading-tight">{{ type === 'fractalNoise' ? text('细砂', 'Fine grit') : text('云纹', 'Marble') }}</p>
                </div>
            </div>
        </NoiseBackground>
        <DemoChoices v-model="type" :label="text('纹理', 'Texture')" :options="textures" />
        <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 font-bold">
                <p :id="labelId">{{ text('不透明度', 'Opacity') }}</p>
                <span class="font-mono tabular-nums">{{ opacityText(percent) }}</span>
            </div>
            <Slider v-model="opacity" :max="FULL_PERCENT" :step="OPACITY_STEP" :aria-labelledby="labelId" :get-value-text="opacityText" />
        </div>
        <div class="motion-reduce:hidden">
            <DemoField v-slot="{ id }" inline :label="text('播放纹理动画', 'Animate texture')">
                <Switch :id="id" v-model="animated" :disabled="percent === 0" />
            </DemoField>
            <p v-if="percent === 0" class="mt-2 text-sm font-medium">
                {{ text('调高不透明度即可播放。', 'Raise the opacity to enable animation.') }}
            </p>
        </div>
        <p class="hidden font-bold motion-reduce:block">{{ text('已按系统偏好保留静态纹理。', 'Reduced motion is on. The texture stays still.') }}</p>
    </div>
</template>
