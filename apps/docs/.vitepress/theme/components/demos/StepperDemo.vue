<script setup lang="ts">
import { useI18n } from '@/theme/lib/i18n'
import { ref, useId } from 'vue'
import { Button, Stepper } from 'brutx-ui-vue'
import type { StepperStep } from 'brutx-ui-vue'

const { text } = useI18n()
const labelId = useId()

const steps: StepperStep[] = [
    { id: 1, title: text('账户信息', 'Account'), description: text('填写基本资料', 'Add your details') },
    { id: 2, title: text('安全设置', 'Security'), description: text('设置密码与验证', 'Choose a password') },
    { id: 3, title: text('偏好配置', 'Preferences'), description: text('个性化设置', 'Set your preferences') },
    { id: 4, title: text('完成', 'Finish'), description: text('注册成功', 'Account ready') },
]

const current = ref(0)
const vertical = ref(0)
const accent = ref(0)
const large = ref(0)
const readOnlyStep = 1

function prev() { if (current.value > 0) current.value-- }
function next() { if (current.value < steps.length - 1) current.value++ }
</script>

<template>
    <div class="@container min-w-0 wrap-anywhere flex flex-col gap-6 w-full max-w-2xl mx-auto">
        <div class="border-3 border-brutal shadow-brutal rounded-brutal p-3 @sm:p-5 bg-brutal-bg">
            <p :id="`${labelId}-horizontal`" class="text-xs font-bold text-brutal-muted-foreground mb-4 uppercase tracking-widest">{{ text('水平', 'Horizontal') }}</p>
            <Stepper :aria-labelledby="`${labelId}-horizontal`" v-model="current" :steps="steps" orientation="horizontal" />

            <div class="mt-6 flex flex-wrap justify-between gap-3">
                <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    :disabled="current === 0"
                    @click="prev"
                >
                    <span aria-hidden="true" class="rtl:rotate-180">←</span> {{ text('上一步', 'Back') }}
                </Button>
                <Button
                    variant="primary"
                    size="sm"
                    type="button"
                    :disabled="current === steps.length - 1"
                    @click="next"
                >
                    {{ text('下一步', 'Next') }} <span aria-hidden="true" class="rtl:rotate-180">→</span>
                </Button>
            </div>
        </div>

        <div class="border-3 border-brutal shadow-brutal rounded-brutal p-3 @sm:p-5 bg-brutal-bg">
            <p :id="`${labelId}-vertical`" class="text-xs font-bold text-brutal-muted-foreground mb-4 uppercase tracking-widest">{{ text('垂直', 'Vertical') }}</p>
            <Stepper :aria-labelledby="`${labelId}-vertical`" v-model="vertical" :steps="steps" orientation="vertical" />
        </div>

        <div class="border-3 border-brutal shadow-brutal rounded-brutal p-3 @sm:p-5 bg-brutal-bg">
            <p :id="`${labelId}-accent`" class="text-xs font-bold text-brutal-muted-foreground mb-4 uppercase tracking-widest">{{ text('变体 (accent)', 'Accent') }}</p>
            <Stepper :aria-labelledby="`${labelId}-accent`" v-model="accent" :steps="steps" orientation="horizontal" variant="accent" />
        </div>

        <div class="border-3 border-brutal shadow-brutal rounded-brutal p-3 @sm:p-5 bg-brutal-bg">
            <p :id="`${labelId}-large`" class="text-xs font-bold text-brutal-muted-foreground mb-4 uppercase tracking-widest">{{ text('尺寸 (lg)', 'Large') }}</p>
            <Stepper :aria-labelledby="`${labelId}-large`" v-model="large" :steps="steps" orientation="horizontal" size="lg" />
        </div>

        <div class="border-3 border-brutal shadow-brutal rounded-brutal p-3 @sm:p-5 bg-brutal-bg">
            <p :id="`${labelId}-readonly`" class="text-xs font-bold text-brutal-muted-foreground mb-4 uppercase tracking-widest">{{ text('不可点击', 'Read-only') }}</p>
            <Stepper :aria-labelledby="`${labelId}-readonly`" :model-value="readOnlyStep" :steps="steps" orientation="horizontal" :clickable="false" />
        </div>
    </div>
</template>
