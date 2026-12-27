---
title: Pricing Section
description: Unified pricing block supporting one-time pricing, monthly/annual toggle, multi-plan comparison, and popular plan highlighting.
translated: true
---

# Pricing Section

Compare plans, switch between monthly and annual billing, or display a one-time offer. Select a print club plan and change the billing period to see the summary update.

## Demo

<ComponentPreview>
  <PricingSectionDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="pricing-section" />

## Usage

`priceMonthly` is the monthly price. `priceAnnually` is the monthly equivalent when billed annually. Listen to `plan-select` for the plan name and use `v-model` for the current billing period.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { PricingSection, type BrutalistPricingPlan } from 'brutx-ui-vue'

const billing = ref<'monthly' | 'annually'>('monthly')
const selection = ref('')
const plans: BrutalistPricingPlan[] = [
    {
        name: 'Solo',
        description: 'For independent artists',
        priceMonthly: '$9',
        priceAnnually: '$7',
        features: ['Standard paper', { text: 'Spot colors', included: false }],
        buttonVariant: 'outline',
    },
    {
        name: 'Studio',
        description: 'For small creative teams',
        priceMonthly: '$29',
        priceAnnually: '$23',
        features: ['All paper stocks', 'Spot colors'],
        popular: true,
        badge: 'Best value',
        buttonVariant: 'primary',
    },
]
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <PricingSection v-model="billing" :plans="plans" title="Print club" @plan-select="selection = $event" />
        <p role="status">{{ selection || 'Choose a plan' }}</p>
    </div>
</template>
```

## SaaS Preset

`preset="saas"` supplies a localized title, three plans, and billing controls. Override the preset with `title`, `popularText`, and a populated `plans` array.

```vue
<script setup lang="ts">
import { PricingSection } from 'brutx-ui-vue'
</script>

<template>
    <PricingSection preset="saas" />
</template>
```

Set `billing-mode="none"` to hide the switcher and prioritize `price`. Subscription-only plans keep their billing unit. For a quote, omit the price and provide a contact button.

```vue
<script setup lang="ts">
import { PricingSection, type BrutalistPricingPlan } from 'brutx-ui-vue'

const plans: BrutalistPricingPlan[] = [
    {
        name: 'Lifetime',
        price: '$99',
        description: 'One purchase for ongoing access',
        features: ['Individual license'],
        buttonText: 'Buy lifetime access',
    },
    {
        name: 'Custom',
        description: 'Priced per project',
        features: ['Team license'],
        buttonText: 'Contact sales',
        buttonVariant: 'outline',
    },
]
</script>

<template>
    <PricingSection title="One-time and custom plans" billing-mode="none" :plans="plans" />
</template>
```

## Data Types

```ts
interface PricingFeature {
    text: string
    included?: boolean
}

interface BrutalistPricingPlan {
    name: string
    price?: string
    priceMonthly?: string
    priceAnnually?: string
    description: string
    features: Array<string | PricingFeature>
    ctaText?: string
    buttonText?: string
    popular?: boolean
    badge?: string
    variant?: 'primary' | 'secondary' | 'default' | 'interactive' | 'elevated' | 'flat'
    buttonVariant?: 'default' | 'primary' | 'secondary' | 'accent' | 'danger' | 'success' | 'outline' | 'ghost' | 'link'
}
```

## Props

| Prop | Type | Default | Description |
|------|------|--------|------|
| `title` | `string` | locale: `pricingSection.defaultTitle` | Title text |
| `subtitle` | `string` | — | Subtitle text |
| `plans` | `BrutalistPricingPlan[]` | `[]` | Pricing plan list |
| `preset` | `'saas'` | — | Preset mode; pass `'saas'` to enable the built-in three-tier SaaS default data and fallback behavior |
| `billingMode` | `'auto' \| 'toggle' \| 'none'` | `'auto'` (`'toggle'` when `preset='saas'`) | Billing mode: `auto` for auto-detection, `toggle` to force display, `none` to hide |
| `modelValue` | `'monthly' \| 'annually'` | — | Currently selected billing cycle (v-model) |
| `defaultBilling` | `'monthly' \| 'annually'` | `'monthly'` | Default billing cycle |
| `popularText` | `string` | locale: `pricingSection.mostPopular` | Popular plan badge text |
| `class` | `string` | — | Custom CSS class |

## Events

| Event | Parameters | Description |
|------|------|------|
| `update:modelValue` | `'monthly'` or `'annually'` | Requests a billing change to `monthly` or `annually`. |
| `plan-select` | `planName: string` | Emitted when a plan is selected; parameter is the plan name |

## Accessibility

- Use `Tab` to reach the billing control. Switch periods with the left and right arrows, press `Home` for monthly billing or `End` for annual billing. The selected tab uses `aria-selected`. In controlled mode, selection and pricing update when the parent accepts the change.
- Each plan has one purchase button. Activate it with `Enter` or `Space` to emit `plan-select`. A plan with `variant="interactive"` uses the static `default` card style. Use `popular` to highlight a plan and `buttonVariant` to emphasize its action.
- `buttonText` takes precedence over `ctaText`. When both are blank, the default button label includes the plan name. The description references the plan and its current price.
- A plan’s `badge` overrides `popularText`. The label stays still. The decorative stripe pulses once when motion is allowed.
