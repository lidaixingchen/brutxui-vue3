<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, RadioGroup, RadioGroupItem } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const selected = ref('option-1')
const density = ref('comfortable')

const variantsLabelId = useId()
const defaultVariantId = useId()
const secondaryVariantId = useId()
const dangerVariantId = useId()
const disabledVariantId = useId()
const defaultDensityId = useId()
const comfortableDensityId = useId()
const compactDensityId = useId()
</script>

<template>
    <div class="min-w-0 max-w-full space-y-6 wrap-anywhere">
        <div>
            <p :id="variantsLabelId" class="text-sm font-black mb-2">{{ text('颜色变体', 'Color variants') }}</p>
            <RadioGroup v-model="selected" :aria-labelledby="variantsLabelId" orientation="vertical">
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="defaultVariantId" value="option-1" />
                    <Label :for="defaultVariantId">{{ text('默认', 'Default') }}</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="secondaryVariantId" value="option-2" variant="secondary" />
                    <Label :for="secondaryVariantId">{{ text('次要', 'Secondary') }}</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="dangerVariantId" value="option-3" variant="danger" />
                    <Label :for="dangerVariantId">{{ text('危险', 'Danger') }}</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="disabledVariantId" value="option-4" disabled />
                    <Label :for="disabledVariantId" disabled>{{ text('禁用', 'Disabled') }}</Label>
                </div>
            </RadioGroup>
        </div>

        <div class="pt-4 border-t-3 border-brutal-border">
            <p class="text-sm font-black mb-2">{{ text('布局密度', 'Layout density') }}</p>
            <RadioGroup v-model="density" :aria-label="text('布局密度', 'Layout density')" orientation="vertical">
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="defaultDensityId" value="default" />
                    <Label :for="defaultDensityId">{{ text('默认', 'Default') }}</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="comfortableDensityId" value="comfortable" />
                    <Label :for="comfortableDensityId">{{ text('舒适', 'Comfortable') }}</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="compactDensityId" value="compact" />
                    <Label :for="compactDensityId">{{ text('紧凑', 'Compact') }}</Label>
                </div>
            </RadioGroup>
        </div>
    </div>
</template>
