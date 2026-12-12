# 营销与展示区块

## BrutalistHero

```vue
<BrutalistHero
  title="构建大胆的界面"
  subtitle="快速创建新粗野主义风格应用"
  primary-cta-text="开始使用"
  secondary-cta-text="源码"
  @primary-cta="handlePrimary"
  @secondary-cta="handleSecondary"
/>
```

按钮触发 `primary-cta` 和 `secondary-cta`，由页面处理导航。`terminal` 插槽可替换右侧终端内容。

## PricingSection

在配置好 [CLI 源码接入](../installation.md#cli-源码)的项目中运行 `pnpm dlx brutx-vue@latest add pricing-section`。下面使用默认 Vite 路径。npm 项目将组件导入替换为 `import { PricingSection } from 'brutx-ui-vue/pricing-section'`。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import PricingSection from '@/components/ui/pricing-section/PricingSection.vue'

const billing = ref<'monthly' | 'annually'>('monthly')
const selection = ref('')

function selectPlan(planName: string) {
    selection.value = `${planName} · ${billing.value}`
}
</script>

<template>
    <PricingSection v-model="billing" preset="saas" @plan-select="selectPlan" />
    <p role="status">{{ selection }}</p>
</template>
```

用 `v-model` 保存计费周期。`plan-select` 只传方案名称，提交订单或跳转时从 `billing.value` 读取当时的周期。用键盘切换年付再选择方案，结果应包含 `annually`。切回月付并重新选择，结果应包含 `monthly`。

### 自定义方案

把 `preset="saas"` 替换为 `:plans="plans"`。按次计费时填写 `price`，按周期计费时填写 `priceMonthly` 和 `priceAnnually`，默认的 `billing-mode="auto"` 会按价格字段决定是否展示切换开关。

```ts
const plans = [
  {
    name: '专业版',
    description: '适合协作团队',
    priceMonthly: '¥99',
    priceAnnually: '¥79',
    features: ['无限项目', { text: '专属支持', included: true }],
    buttonText: '选择专业版',
    popular: true,
  },
]
```
