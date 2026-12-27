---
title: Pricing Section 定价区
description: 统一定价区块，支持一次性价格、月付/年付切换、多方案对比和热门方案强调。
---

# Pricing Section 定价区

并排比较方案、切换按月或按年计费，也可以展示一次性价格。试着选择一张印刷会员卡，再切换周期查看计费明细。

## 预览

<ComponentPreview>
  <PricingSectionDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="pricing-section" />

## 用法

`priceMonthly` 是月付价格，`priceAnnually` 是按年计费时折算的月价。`plan-select` 提供选中的方案名称，`v-model` 同步当前计费周期。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { PricingSection, type BrutalistPricingPlan } from 'brutx-ui-vue'

const billing = ref<'monthly' | 'annually'>('monthly')
const selection = ref('')
const plans: BrutalistPricingPlan[] = [
    {
        name: '个人版',
        description: '给独立创作者',
        priceMonthly: '$9',
        priceAnnually: '$7',
        features: ['标准纸张', { text: '专色油墨', included: false }],
        buttonVariant: 'outline',
    },
    {
        name: '工作室版',
        description: '给小型创作团队',
        priceMonthly: '$29',
        priceAnnually: '$23',
        features: ['任选纸张', '专色油墨'],
        popular: true,
        badge: '推荐',
        buttonVariant: 'primary',
    },
]
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <PricingSection v-model="billing" :plans="plans" title="印刷会员" @plan-select="selection = $event" />
        <p role="status">{{ selection || '请选择方案' }}</p>
    </div>
</template>
```

## SaaS 预设

`preset="saas"` 提供本地化标题、三档方案和周期切换。可用 `title`、`popularText` 和非空的 `plans` 覆盖预设。

```vue
<script setup lang="ts">
import { PricingSection } from 'brutx-ui-vue'
</script>

<template>
    <PricingSection preset="saas" />
</template>
```

设置 `billing-mode="none"` 隐藏切换器，优先显示 `price`。仅有订阅价格时仍标明真实计费周期。询价方案可省略价格，直接提供联系按钮。

```vue
<script setup lang="ts">
import { PricingSection, type BrutalistPricingPlan } from 'brutx-ui-vue'

const plans: BrutalistPricingPlan[] = [
    {
        name: '永久版',
        price: '$99',
        description: '一次购买，长期使用',
        features: ['个人授权'],
        buttonText: '购买永久版',
    },
    {
        name: '定制版',
        description: '按项目报价',
        features: ['团队授权'],
        buttonText: '联系销售',
        buttonVariant: 'outline',
    },
]
</script>

<template>
    <PricingSection title="买断与定制" billing-mode="none" :plans="plans" />
</template>
```

## 数据类型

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

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `title` | `string` | locale: `pricingSection.defaultTitle` | 标题文本 |
| `subtitle` | `string` | — | 副标题文本 |
| `plans` | `BrutalistPricingPlan[]` | `[]` | 定价方案列表 |
| `preset` | `'saas'` | — | 预设模式，传 `'saas'` 启用内置 SaaS 三档默认数据与回退逻辑 |
| `billingMode` | `'auto' \| 'toggle' \| 'none'` | `'auto'`（`preset='saas'` 时为 `'toggle'`） | 计费模式：auto 自动检测，toggle 强制显示，none 隐藏 |
| `modelValue` | `'monthly' \| 'annually'` | — | 当前选中的计费周期（v-model） |
| `defaultBilling` | `'monthly' \| 'annually'` | `'monthly'` | 默认计费周期 |
| `popularText` | `string` | locale: `pricingSection.mostPopular` | 热门方案徽章文本 |
| `class` | `string` | — | 自定义样式类 |

## 事件

| 事件 | 参数 | 说明 |
|------|------|------|
| `update:modelValue` | `'monthly'` 或 `'annually'` | 请求切换计费周期时触发，值为 `monthly` 或 `annually`。 |
| `plan-select` | `planName: string` | 选择方案时触发，参数为方案名称 |

## 可访问性

- 用 `Tab` 进入计费周期切换区。左右方向键切换周期，`Home` 选择月付，`End` 选择年付。当前选项通过 `aria-selected` 标记。受控模式下，父组件确认变更后才更新选中项和价格。
- 每个方案只有购买按钮会触发 `plan-select`。按 `Enter` 或空格键可选购。方案的 `variant="interactive"` 使用 `default` 的静态卡片样式。可用 `popular` 突出推荐方案，用 `buttonVariant` 强调购买操作。
- `buttonText` 优先于 `ctaText`。两者均为空时，默认按钮文字包含方案名称。按钮说明关联当前方案和实际价格。
- 单个方案的 `badge` 优先于 `popularText`。推荐文案保持清晰，顶部装饰条在允许动态效果时只闪动一次。
