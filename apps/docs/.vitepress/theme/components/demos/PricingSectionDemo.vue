<script setup lang="ts">
import { computed, ref } from 'vue'
import { PricingSection, type BrutalistPricingPlan } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const billing = ref<'monthly' | 'annually'>('monthly')
const selection = ref<string>()
const offers = computed<BrutalistPricingPlan[]>(() => [
    {
        name: text('个人版', 'Solo'),
        description: text('给独立创作者', 'For independent artists'),
        priceMonthly: '$9',
        priceAnnually: '$7',
        features: [
            text('每月 5 张海报', '5 prints a month'),
            text('标准纸张', 'Standard paper'),
            { text: text('专色油墨', 'Spot colors'), included: false },
        ],
        buttonVariant: 'outline',
    },
    {
        name: text('工作室版', 'Studio'),
        description: text('给小型创作团队', 'For small creative teams'),
        priceMonthly: '$29',
        priceAnnually: '$23',
        features: [
            text('每月 25 张海报', '25 prints a month'),
            text('任选纸张', 'All paper stocks'),
            text('专色油墨', 'Spot colors'),
        ],
        popular: true,
        buttonVariant: 'primary',
    },
])
const plans = computed(() => offers.value.map(plan => selection.value === plan.name
    ? { ...plan, buttonText: text('取消选择', 'Deselect'), buttonVariant: 'success' as const }
    : plan))
function choose(name: string) {
    selection.value = selection.value === name ? undefined : name
}
const summary = computed(() => {
    const selected = offers.value.find(plan => plan.name === selection.value)
    if (!selected) return text('选择方案可预览计费明细。', 'Choose a plan to preview billing.')
    const annual = billing.value === 'annually'
    const price = annual ? selected.priceAnnually : selected.priceMonthly
    return text(
        `已选${selected.name} · 每月 ${price} · ${annual ? '按年计费' : '按月计费'}`,
        `${selected.name} selected · ${price}/mo · ${annual ? 'Billed annually' : 'Billed monthly'}`,
    )
})
</script>

<template>
    <div class="grid w-full min-w-0 grid-cols-1 gap-6 wrap-anywhere">
        <PricingSection
            v-model="billing" :title="text('印刷会员', 'Print club')"
            :subtitle="text('按月印制海报，年付可享优惠。', 'Get fresh prints each month. Save with annual billing.')"
            :plans="plans" :popular-text="text('推荐', 'Best value')" @plan-select="choose"
        />
        <p role="status" class="border-3 border-brutal bg-brutal-accent px-4 py-3 text-center font-bold text-brutal-accent-foreground">
            {{ summary }}
        </p>
    </div>
</template>
