<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, RadioGroup, RadioGroupItem } from 'brutx-ui-vue'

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
    <div class="space-y-6">
        <div>
            <p :id="variantsLabelId" class="text-sm font-black mb-2">颜色变体</p>
            <RadioGroup v-model="selected" :aria-labelledby="variantsLabelId" orientation="vertical">
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="defaultVariantId" value="option-1" />
                    <Label :for="defaultVariantId">默认</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="secondaryVariantId" value="option-2" variant="secondary" />
                    <Label :for="secondaryVariantId">次要</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="dangerVariantId" value="option-3" variant="danger" />
                    <Label :for="dangerVariantId">危险</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="disabledVariantId" value="option-4" disabled />
                    <Label :for="disabledVariantId" disabled>禁用</Label>
                </div>
            </RadioGroup>
        </div>

        <div class="pt-4 border-t-3 border-brutal-border">
            <p class="text-sm font-black mb-2">布局密度（自定义 aria-label）</p>
            <RadioGroup v-model="density" aria-label="布局密度" orientation="vertical">
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="defaultDensityId" value="default" />
                    <Label :for="defaultDensityId">默认</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="comfortableDensityId" value="comfortable" />
                    <Label :for="comfortableDensityId">舒适</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="compactDensityId" value="compact" />
                    <Label :for="compactDensityId">紧凑</Label>
                </div>
            </RadioGroup>
        </div>
    </div>
</template>
