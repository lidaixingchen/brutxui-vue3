---
title: Rate 评分
description: 评分组件，拥有醒目的粗描边、亮黄色填充和悬浮缩放的微小交互动作。
---

# Rate 评分

基于 Lucide Star 矢量星星构建的评分组件。选中的星星拥有高饱和的 HSL themed 金黄色填充、粗黑描边，并且在 hover 时具有弹性的微交互放大和位移反馈。

## 预览

<ComponentPreview>
  <RateDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="rate" />

## 用法

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(3)
</script>

<template>
    <Rate v-model="value" aria-label="商品评分" />
</template>
```

Rate 默认使用当前语言包中的评分名称。可通过 `aria-label` 自定义名称，也可用 `aria-labelledby` 关联页面上的可见标签；提供 `aria-labelledby` 时会优先采用外部标签。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Rate } from 'brutx-ui-vue'

const id = useId()
const value = ref(3)
</script>

<template>
    <p :id="id">商品评分</p>
    <Rate v-model="value" :aria-labelledby="id" />
</template>
```

### 允许半星

启用 `allow-half` 后，点击星星靠近第一颗星的一半可选半分，另一半选整分。从右到左排版时，右半边选半分，左半边选整分。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(2.5)
</script>

<template>
    <Rate v-model="value" aria-label="商品评分" allow-half />
</template>
```

### 自定义星星数

通过 `max` 属性可以调整评分的上限（默认为 `5`）。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(6)
</script>

<template>
    <Rate v-model="value" aria-label="商品评分" :max="10" />
</template>
```

### 只读模式

添加 `readonly` 展示已有评分，停止悬停预览、点击选择和键盘修改。

通过 `disabled` 禁用评分控件。切换到只读或禁用状态时，图标立即恢复显示绑定的评分。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(3.5)
</script>

<template>
    <Rate v-model="value" aria-label="商品评分" readonly allow-half />
</template>
```

## 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小图标，紧凑间距 |
| `md` | 默认图标和间距 |
| `lg` | 大图标，宽松间距 |

## API 参考

<span id="rate"></span>
<span id="rate-1"></span>

<span id="事件"></span>

<ComponentApi name="rate" />

## 可访问性

- **键盘操作**　左右键沿星星排列方向调整评分。默认向右增加，从右到左排版时向左增加。上键始终增加，下键始终减少。`Home` 归零，`End` 选取最高分。启用 `allowHalf` 时方向键按半分调整。只读时移出 Tab 顺序并停止键盘修改。
- **ARIA 属性**：组件根元素设置了 `role="slider"` 角色，同时声明 `aria-valuenow` 对应当前评分值，`aria-valuemin="0"`，`aria-valuemax` 对应 `max`，且有 `aria-readonly` 属性标记只读状态
- **无障碍名称**：默认名称来自当前语言包；`aria-labelledby` 关联外部可见标签并优先于 `aria-label`，未关联外部标签时可用 `aria-label` 自定义名称
- **动效降级**：敲选图标后的敲印回弹会读取 `prefers-reduced-motion`，开启“减弱动态效果”时不播放该动画
