---
title: Statistic 统计数值
description: 粗野主义风格的统计数值展示组件，支持高精度大数安全格式化、前后缀、趋势指示与本地化定制。
---

# Statistic 统计数值

用 `Statistic` 展示金额、数量或比例。读数会随栏宽调节字号，缩到正文字号后优先在数字分组之间换行。

## 预览

<ComponentPreview>
  <StatisticDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="statistic" />

## 用法

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Statistic title="海报印量" :value="1468" trend="up" />
        <Statistic title="实收金额" value="61328.80" prefix="¥" :precision="2" variant="card" />
        <Statistic title="退货率" value="1.45" suffix="%" trend="down" />
    </div>
</template>
```

### 超大数值与高精度

超过 JavaScript 安全整数范围的数值请从数据源开始用字符串或 `bigint` 传递。转成 `number` 时已经丢失的低位无法恢复。`precision` 可指定保留的小数位数，范围为 0 至 20，默认保留输入的小数位。

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Statistic title="累计印量" :value="123456789012345678901234567890n" />
        <Statistic title="账面余额" value="9007199254740993.45" prefix="¥" :precision="2" />
    </div>
</template>
```

### 自定义千分位与小数分隔符

`locale` 决定数字系统、负号和分组方式。可单独指定分隔符，或把 `group-separator` 设为空字符串来隐藏分组符号。

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Statistic title="德语格式" value="1234567.89" locale="de-DE" />
        <Statistic
            title="定制分隔符"
            value="1234567.89"
            group-separator=" "
            decimal-separator=","
            :precision="2"
        />
    </div>
</template>
```

## 变体

| 变体 | 说明 |
| --- | --- |
| `default` | 适合放在已有面板内的内联读数 |
| `card` | 使用主题粗边框和硬阴影 |
| `bordered` | 用粗边框分隔相邻的读数 |
| `subtle` | 用主题浅底色强调关键指标 |

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Statistic title="订单" :value="1200" />
        <Statistic title="已付款" :value="1180" variant="card" />
        <Statistic title="待付款" :value="20" variant="bordered" />
        <Statistic title="已交付" :value="1042" variant="subtle" />
    </div>
</template>
```

## 尺寸

`size` 控制标题和数值的预设字号。窄栏中的长读数会占多行，请让容器高度随内容变化。

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Statistic title="小型" :value="88" size="sm" variant="card" />
        <Statistic title="标准" :value="88" variant="card" />
        <Statistic title="大型" :value="88" size="lg" variant="card" />
    </div>
</template>
```

## 导出类型

组件导出了变体样式函数与 TypeScript 类型定义，方便二次封装：

```ts
import type {
    StatisticProps,
    StatisticValue,
    StatisticVariantProps,
    StatisticContentVariantProps,
} from 'brutx-ui-vue'
import {
    statisticVariants,
    statisticTitleVariants,
    statisticContentVariants,
    statisticValueVariants,
    statisticTrendVariants,
} from 'brutx-ui-vue'
```

## API 参考

<span id="插槽"></span>

<ComponentApi name="statistic" />

## 可访问性

- 为每个读数提供标题和必要的单位。趋势箭头带有供读屏用户使用的方向文本，请在周围的说明中给出比较基准。
- 自定义 `trend` 插槽时，可使用插槽参数 `label` 为图标补充对应的文字。
