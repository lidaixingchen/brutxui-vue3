<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import Button from '../button/Button.vue'
import Card from '../card/Card.vue'
import CardHeader from '../card/CardHeader.vue'
import CardContent from '../card/CardContent.vue'
import CardTitle from '../card/CardTitle.vue'
import CardDescription from '../card/CardDescription.vue'
import CardFooter from '../card/CardFooter.vue'
import Badge from '../badge/Badge.vue'
import Result from '../result/Result.vue'
import { pricingFeatureMarkerVariants } from './pricing-section-variants'
import type { PricingFeature, PricingPlan, BrutalistPricingPlan } from './types'

export type { PricingFeature, PricingPlan, BrutalistPricingPlan };

type ButtonVariant = 'default' | 'primary' | 'secondary' | 'accent' | 'danger' | 'success' | 'outline' | 'ghost' | 'link'
type CardVariant = 'default' | 'elevated' | 'flat' | 'interactive' | 'primary' | 'secondary'
type BillingPeriod = 'monthly' | 'annually'
type BillingMode = 'none' | 'toggle' | 'auto'
type Preset = 'saas'

interface PricingSectionProps {
    title?: string
    subtitle?: string
    plans?: BrutalistPricingPlan[]
    preset?: Preset
    billingMode?: BillingMode
    modelValue?: BillingPeriod
    defaultBilling?: BillingPeriod
    popularText?: string
    class?: string
}

const props = withDefaults(defineProps<PricingSectionProps>(), {
    title: undefined,
    subtitle: undefined,
    plans: undefined,
    preset: undefined,
    billingMode: undefined,
    modelValue: undefined,
    defaultBilling: 'monthly',
    popularText: undefined,
    class: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: BillingPeriod]
    'plan-select': [planName: string]
}>()

const { t } = useLocale()
const internalBilling = ref<BillingPeriod>(props.modelValue ?? props.defaultBilling)

watch(() => props.modelValue, (val) => {
    if (val) internalBilling.value = val
})

const billing = computed<BillingPeriod>({
    get: () => props.modelValue ?? internalBilling.value,
    set: (val) => {
        if (props.modelValue === undefined) internalBilling.value = val
        emit('update:modelValue', val)
    },
})

const isSaasPreset = computed(() => props.preset === 'saas')

const saasDefaultPlans = computed<PricingPlan[]>(() => [
    {
        name: t('pricingSection.planStarterName'),
        description: t('pricingSection.planStarterDescription'),
        priceMonthly: '$0',
        priceAnnually: '$0',
        features: [
            { text: t('pricingSection.feature5Components'), included: true },
            { text: t('pricingSection.featureBasicThemes'), included: true },
            { text: t('pricingSection.featureCommunitySupport'), included: true },
            { text: t('pricingSection.featurePriorityUpdates'), included: false },
            { text: t('pricingSection.featureCustomThemes'), included: false },
        ],
        buttonText: t('pricingSection.planStarterCta'),
        buttonVariant: 'outline' as const,
    },
    {
        name: t('pricingSection.planProName'),
        description: t('pricingSection.planProDescription'),
        priceMonthly: '$19',
        priceAnnually: '$15',
        features: [
            { text: t('pricingSection.featureAllComponents'), included: true },
            { text: t('pricingSection.featureAllThemes'), included: true },
            { text: t('pricingSection.featurePrioritySupport'), included: true },
            { text: t('pricingSection.featurePriorityUpdates'), included: true },
            { text: t('pricingSection.featureCustomThemes'), included: false },
        ],
        popular: true,
        buttonText: t('pricingSection.planProCta'),
        buttonVariant: 'primary' as const,
    },
    {
        name: t('pricingSection.planEnterpriseName'),
        description: t('pricingSection.planEnterpriseDescription'),
        priceMonthly: '$49',
        priceAnnually: '$39',
        features: [
            { text: t('pricingSection.featureAllComponents'), included: true },
            { text: t('pricingSection.featureAllThemes'), included: true },
            { text: t('pricingSection.featureDedicatedSupport'), included: true },
            { text: t('pricingSection.featurePriorityUpdates'), included: true },
            { text: t('pricingSection.featureCustomThemes'), included: true },
        ],
        buttonText: t('pricingSection.planEnterpriseCta'),
        buttonVariant: 'secondary' as const,
    },
])

const resolvedPlans = computed<BrutalistPricingPlan[]>(() => {
    if (props.plans && props.plans.length > 0) return props.plans
    if (isSaasPreset.value) return saasDefaultPlans.value
    return []
})

const resolvedTitle = computed(() => {
    if (props.title) return props.title
    if (isSaasPreset.value) return t('pricingSection.saasTitle')
    return t('pricingSection.defaultTitle')
})

const resolvedSubtitle = computed(() => props.subtitle ?? '')

const resolvedPopularText = computed(() => {
    if (props.popularText) return props.popularText
    if (isSaasPreset.value) return t('pricingSection.saasMostPopular')
    return t('pricingSection.mostPopular')
})

const resolvedBillingMode = computed<BillingMode>(() => {
    if (props.billingMode) return props.billingMode
    if (isSaasPreset.value) return 'toggle'
    return 'auto'
})

const rootClasses = computed(() => cn('grid w-full min-w-0 grid-cols-1 mx-auto max-w-5xl', props.class))

const planGridClasses = computed(() => cn(
    'grid grid-cols-1 gap-6',
    resolvedPlans.value.length >= 2 && '@2xl/pricing-section:grid-cols-2',
    resolvedPlans.value.length >= 3 && '@4xl/pricing-section:grid-cols-3',
))

const hasBillingPlans = computed(() =>
    resolvedPlans.value.some(plan => plan.priceMonthly !== undefined || plan.priceAnnually !== undefined)
)

const showBillingToggle = computed(() =>
    resolvedBillingMode.value === 'toggle' || (resolvedBillingMode.value === 'auto' && hasBillingPlans.value)
)

const billingPeriods = ['monthly', 'annually'] as const
const billingTabs = ref<HTMLDivElement | null>(null)
const billingButtonClasses = computed(() => cn(
    'px-4 py-2 font-black text-sm motion-safe:transition-colors',
    'active:bg-brutal-primary active:text-brutal-primary-foreground',
    FOCUS_RING_CLASSES,
))
const selectedBillingButtonClasses = computed(() => cn(
    billingButtonClasses.value,
    'bg-brutal-accent text-brutal-accent-foreground shadow-brutal-sm',
))
const inactiveBillingButtonClasses = computed(() => cn(
    billingButtonClasses.value,
    'text-brutal-muted-foreground hover:bg-brutal-bg hover:text-brutal-fg',
))

function selectBilling(period: BillingPeriod) {
    if (period !== billing.value) billing.value = period
}

function focusSelectedBillingTab() {
    const tablist = billingTabs.value
    if (tablist?.contains(tablist.ownerDocument.activeElement)) {
        tablist.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    }
}

watch(billing, focusSelectedBillingTab, { flush: 'post' })

function handleBillingKeydown(event: KeyboardEvent, period: BillingPeriod) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return

    let nextPeriod: BillingPeriod
    switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowRight':
            nextPeriod = period === 'monthly' ? 'annually' : 'monthly'
            break
        case 'Home':
            nextPeriod = 'monthly'
            break
        case 'End':
            nextPeriod = 'annually'
            break
        default:
            return
    }

    event.preventDefault()
    if (nextPeriod === billing.value) focusSelectedBillingTab()
    else selectBilling(nextPeriod)
}

const popularBadgeWrapClasses = computed(() =>
    cn('relative z-sticky -mt-8 mb-4 flex justify-center')
)

const popularBadgeClasses = computed(() =>
    cn(
        'max-w-full whitespace-normal break-words text-center motion-safe:animate-pulse',
        !showBillingToggle.value && 'rotate-[1.5deg]',
    )
)

const featureMarkerClasses = computed(() => ({
    included: cn(pricingFeatureMarkerVariants({ included: true })),
    excluded: cn(pricingFeatureMarkerVariants({ included: false })),
}))

function getPlanCardClasses(plan: BrutalistPricingPlan) {
    return cn(
        'flex h-full min-w-0 flex-col',
        plan.popular && 'relative',
        showBillingToggle.value
            ? plan.popular && 'shadow-brutal-stacked'
            : plan.popular && 'bg-brutal-accent/20',
    )
}

function getPlanCardVariant(plan: BrutalistPricingPlan): CardVariant {
    return plan.variant && plan.variant !== 'interactive' ? plan.variant : 'default'
}

function getPlanPrice(plan: BrutalistPricingPlan) {
    if (!showBillingToggle.value) return plan.price ?? plan.priceMonthly ?? plan.priceAnnually ?? ''
    if (billing.value === 'monthly') return plan.priceMonthly ?? plan.price ?? plan.priceAnnually ?? ''
    return plan.priceAnnually ?? plan.priceMonthly ?? plan.price ?? ''
}

function getPriceLabel(plan: BrutalistPricingPlan) {
    if (!showBillingToggle.value) return t('pricingSection.perLifetime')
    if (billing.value === 'monthly') {
        if (plan.priceMonthly !== undefined) return t('pricingSection.perMonth')
        if (plan.price !== undefined) return t('pricingSection.perLifetime')
        if (plan.priceAnnually !== undefined) return t('pricingSection.perMonthBilledAnnually')
        return t('pricingSection.perLifetime')
    }
    if (plan.priceAnnually !== undefined) return t('pricingSection.perMonthBilledAnnually')
    if (plan.priceMonthly !== undefined) return t('pricingSection.perMonth')
    return t('pricingSection.perLifetime')
}

function getFeatureText(feature: string | PricingFeature) {
    return typeof feature === 'string' ? feature : feature.text
}

function isFeatureIncluded(feature: string | PricingFeature) {
    return typeof feature === 'string' ? true : feature.included !== false
}

function getFeatureClasses(feature: string | PricingFeature) {
    return cn(
        'min-w-0 break-words text-sm font-medium',
        !isFeatureIncluded(feature) && 'line-through text-brutal-muted-foreground',
    )
}

function getButtonText(plan: BrutalistPricingPlan) {
    return plan.buttonText ?? plan.ctaText ?? ''
}

function getButtonVariant(plan: BrutalistPricingPlan): ButtonVariant {
    if (plan.buttonVariant) return plan.buttonVariant
    if (plan.variant === 'default') return 'outline'
    if (plan.variant === 'primary' || plan.variant === 'secondary') return plan.variant
    return 'default'
}
</script>

<template>
    <div :class="rootClasses">
        <div class="@container/pricing-section [contain-intrinsic-inline-size:var(--container-5xl)] min-w-0">
            <div class="text-center mb-10">
                <h2 class="text-3xl font-black tracking-tight">
                    {{ resolvedTitle }}
                </h2>
                <p v-if="resolvedSubtitle" class="mt-2 text-brutal-muted-foreground font-medium">
                    {{ resolvedSubtitle }}
                </p>
                <div
                    v-if="showBillingToggle"
                    ref="billingTabs"
                    class="mt-6 inline-flex items-center gap-3 border-3 border-brutal bg-brutal-muted p-1"
                    role="tablist"
                    :aria-label="t('pricingSection.billingPeriod')"
                >
                    <button
                        v-for="period in billingPeriods"
                        :key="period"
                        type="button"
                        role="tab"
                        :aria-selected="billing === period"
                        :tabindex="billing === period ? 0 : -1"
                        :class="billing === period ? selectedBillingButtonClasses : inactiveBillingButtonClasses"
                        @keydown="handleBillingKeydown($event, period)"
                        @click="selectBilling(period)"
                    >
                        {{ period === 'monthly' ? t('pricingSection.monthly') : t('pricingSection.annually') }}
                    </button>
                </div>
            </div>

            <template v-if="resolvedPlans.length > 0">
                <div :class="planGridClasses" role="list" :aria-label="resolvedTitle">
                    <div v-for="(plan, index) in resolvedPlans" :key="plan.name ?? index" role="listitem" class="relative isolate">
                        <Card :variant="getPlanCardVariant(plan)" :class="getPlanCardClasses(plan)">
                            <div v-if="plan.popular" :class="popularBadgeWrapClasses">
                                <Badge variant="primary" :class="popularBadgeClasses">
                                    {{ resolvedPopularText }}
                                </Badge>
                            </div>
                            <div
                                v-if="plan.popular"
                                aria-hidden="true"
                                class="absolute inset-x-0 top-0 h-2 border-b-3 border-brutal bg-pattern-hazard"
                            />
                            <CardHeader>
                                <CardTitle class="wrap-anywhere text-xl">
                                    {{ plan.name }}
                                </CardTitle>
                                <CardDescription class="wrap-anywhere">{{ plan.description }}</CardDescription>
                            </CardHeader>
                            <CardContent class="pb-4">
                                <div class="mb-6 flex flex-wrap items-baseline gap-x-1">
                                    <span class="min-w-0 wrap-anywhere text-4xl font-black">{{ getPlanPrice(plan) }}</span>
                                    <span class="min-w-0 wrap-anywhere text-sm font-bold text-brutal-muted-foreground">{{ getPriceLabel(plan) }}</span>
                                </div>
                                <ul class="space-y-3">
                                    <li v-for="(feature, fIndex) in plan.features" :key="fIndex" class="flex min-w-0 items-start gap-2">
                                        <span
                                            aria-hidden="true"
                                            :class="featureMarkerClasses[isFeatureIncluded(feature) ? 'included' : 'excluded']"
                                        >{{ isFeatureIncluded(feature) ? '✓' : '[ ]' }}</span>
                                        <span class="sr-only">{{ isFeatureIncluded(feature) ? t('pricingSection.featureIncluded') : t('pricingSection.featureExcluded') }}</span>
                                        <span :class="getFeatureClasses(feature)">{{ getFeatureText(feature) }}</span>
                                    </li>
                                </ul>
                            </CardContent>
                            <CardFooter class="mt-auto">
                                <Button :variant="getButtonVariant(plan)" class="h-auto min-h-11 w-full py-2 whitespace-normal wrap-anywhere" @click="emit('plan-select', plan.name)">
                                    {{ getButtonText(plan) }}
                                </Button>
                            </CardFooter>
                        </Card>
                    </div>
                </div>
            </template>
            <Result v-else status="empty" :title="t('pricingSection.emptyTitle')" />
        </div>
    </div>
</template>
