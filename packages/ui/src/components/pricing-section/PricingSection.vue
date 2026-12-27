<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { queryContainerGrid } from '@/lib/container-classes'
import { cn } from '@/lib/utils'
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

interface PricingSectionProps extends /* @vue-ignore */ TextElementAttributes {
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
    if (props.title?.trim()) return props.title
    if (isSaasPreset.value) return t('pricingSection.saasTitle')
    return t('pricingSection.defaultTitle')
})

const resolvedSubtitle = computed(() => props.subtitle ?? '')

const resolvedPopularText = computed(() => {
    if (props.popularText?.trim()) return props.popularText
    if (isSaasPreset.value) return t('pricingSection.saasMostPopular')
    return t('pricingSection.mostPopular')
})

const resolvedBillingMode = computed<BillingMode>(() => {
    if (props.billingMode) return props.billingMode
    if (isSaasPreset.value) return 'toggle'
    return 'auto'
})

const rootClasses = computed(() => cn(queryContainerGrid, 'mx-auto max-w-5xl wrap-anywhere', props.class))

const planGridClasses = computed(() => cn(
    'grid grid-cols-1 gap-6',
    resolvedPlans.value.length >= 2 && '@xl/pricing-section:grid-cols-2',
    resolvedPlans.value.length >= 3 && '@4xl/pricing-section:grid-cols-3',
))

const hasBillingPlans = computed(() =>
    resolvedPlans.value.some(plan => plan.priceMonthly?.trim() || plan.priceAnnually?.trim())
)

const showBillingToggle = computed(() =>
    resolvedPlans.value.length > 0
    && (resolvedBillingMode.value === 'toggle' || (resolvedBillingMode.value === 'auto' && hasBillingPlans.value))
)

const billingPeriods = ['monthly', 'annually'] as const
const billingTabs = ref<HTMLDivElement | null>(null)
const billingButtonClasses = [
    'h-auto min-h-11 min-w-0 border-0 px-1 py-2 text-xs tracking-normal whitespace-normal wrap-anywhere',
    '@3xs/pricing-section:px-3 @3xs/pricing-section:text-sm',
]
const selectedBillingButtonClasses = computed(() => cn(
    billingButtonClasses,
    'bg-brutal-accent text-brutal-accent-foreground shadow-brutal-sm',
    'hover:bg-brutal-accent hover:text-brutal-accent-foreground active:bg-brutal-accent active:text-brutal-accent-foreground',
))
const inactiveBillingButtonClasses = computed(() => cn(
    billingButtonClasses,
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
        'min-w-0 max-w-full whitespace-normal wrap-anywhere text-center',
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
    const lifetime = plan.price?.trim()
    const monthly = plan.priceMonthly?.trim()
    const annual = plan.priceAnnually?.trim()
    if (!showBillingToggle.value && lifetime) return { amount: lifetime, label: t('pricingSection.perLifetime') }
    if (billing.value === 'annually' && annual) return { amount: annual, label: t('pricingSection.perMonthBilledAnnually') }
    if (monthly) return { amount: monthly, label: t('pricingSection.perMonth') }
    if (lifetime) return { amount: lifetime, label: t('pricingSection.perLifetime') }
    if (annual) return { amount: annual, label: t('pricingSection.perMonthBilledAnnually') }
    return undefined
}

const sectionId = useId()
const panelId = `${sectionId}-plans`
const billingTabId = (period: BillingPeriod) => `${sectionId}-${period}`
const offers = computed(() => resolvedPlans.value.map((plan, index) => {
    const price = getPlanPrice(plan)
    const nameId = `${sectionId}-name-${index}`
    const priceId = `${sectionId}-price-${index}`
    return {
        plan,
        price,
        nameId,
        priceId,
        descriptionIds: price ? `${nameId} ${priceId}` : nameId,
        badge: plan.badge?.trim() || (plan.popular ? resolvedPopularText.value : undefined),
        buttonText: plan.buttonText?.trim() || plan.ctaText?.trim() || t('pricingSection.selectPlan', { name: plan.name }),
    }
}))

function getFeatureText(feature: string | PricingFeature) {
    return typeof feature === 'string' ? feature : feature.text
}

function isFeatureIncluded(feature: string | PricingFeature) {
    return typeof feature === 'string' ? true : feature.included !== false
}

function getFeatureClasses(feature: string | PricingFeature) {
    return cn(
        'min-w-0 wrap-anywhere text-sm font-medium',
        !isFeatureIncluded(feature) && 'line-through text-brutal-muted-foreground',
    )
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
                <h2 class="text-2xl font-black tracking-tight @sm/pricing-section:text-3xl">
                    {{ resolvedTitle }}
                </h2>
                <p v-if="resolvedSubtitle" class="mt-2 text-brutal-muted-foreground font-medium">
                    {{ resolvedSubtitle }}
                </p>
                <div
                    v-if="showBillingToggle"
                    ref="billingTabs"
                    class="mt-6 inline-grid max-w-full grid-cols-2 items-stretch gap-2 rounded-brutal border-3 border-brutal bg-brutal-muted p-1"
                    role="tablist"
                    :aria-label="t('pricingSection.billingPeriod')"
                >
                    <Button
                        v-for="period in billingPeriods"
                        :id="billingTabId(period)"
                        :key="period"
                        variant="ghost"
                        size="sm"
                        type="button"
                        role="tab"
                        :aria-controls="panelId"
                        :aria-selected="billing === period"
                        :tabindex="billing === period ? 0 : -1"
                        :class="billing === period ? selectedBillingButtonClasses : inactiveBillingButtonClasses"
                        @keydown="handleBillingKeydown($event, period)"
                        @click="selectBilling(period)"
                    >
                        {{ period === 'monthly' ? t('pricingSection.monthly') : t('pricingSection.annually') }}
                    </Button>
                </div>
            </div>

            <div
                v-if="offers.length"
                :id="panelId"
                :role="showBillingToggle ? 'tabpanel' : undefined"
                :aria-labelledby="showBillingToggle ? billingTabId(billing) : undefined"
            >
                <div :class="planGridClasses" role="list" :aria-label="resolvedTitle">
                    <div
                        v-for="{ plan, price, nameId, priceId, descriptionIds, badge, buttonText } in offers"
                        :key="plan.name"
                        role="listitem"
                        class="relative isolate min-w-0"
                    >
                        <Card :variant="getPlanCardVariant(plan)" :class="getPlanCardClasses(plan)">
                            <div v-if="badge" :class="popularBadgeWrapClasses">
                                <Badge variant="primary" :class="popularBadgeClasses">
                                    {{ badge }}
                                </Badge>
                            </div>
                            <div
                                v-if="plan.popular"
                                aria-hidden="true"
                                class="absolute inset-x-0 top-0 h-2 border-b-3 border-brutal bg-pattern-hazard motion-safe:animate-pulse motion-safe:[animation-iteration-count:1]"
                            />
                            <CardHeader>
                                <CardTitle class="wrap-anywhere text-xl">
                                    <span :id="nameId">{{ plan.name }}</span>
                                </CardTitle>
                                <CardDescription class="wrap-anywhere">{{ plan.description }}</CardDescription>
                            </CardHeader>
                            <CardContent class="pb-4">
                                <div v-if="price" :id="priceId" class="mb-6 flex flex-wrap items-baseline gap-x-1">
                                    <span class="min-w-0 wrap-anywhere text-3xl font-black @sm/pricing-section:text-4xl">{{ price.amount }}</span>
                                    <span class="min-w-0 wrap-anywhere text-sm font-bold text-brutal-muted-foreground">{{ price.label }}</span>
                                </div>
                                <ul v-if="plan.features.length" class="space-y-3">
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
                                <Button
                                    :variant="getButtonVariant(plan)"
                                    :aria-describedby="descriptionIds"
                                    class="h-auto min-h-11 w-full min-w-0 py-2 whitespace-normal wrap-anywhere"
                                    @click="emit('plan-select', plan.name)"
                                >
                                    {{ buttonText }}
                                </Button>
                            </CardFooter>
                        </Card>
                    </div>
                </div>
            </div>
            <Result v-else status="empty" :title="t('pricingSection.emptyTitle')" />
        </div>
    </div>
</template>
