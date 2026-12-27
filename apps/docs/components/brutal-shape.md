---
title: BrutalShape 图腾
description: 浏览五类 SVG 图腾，调节描边并复制名称，给卡片、按钮和标题添加图形。
---

# BrutalShape 图腾

选择分类和图腾，拖动滑块查看线条粗细，复制名称后传给 `name`。图形默认使用主题的强调色和前景色。

## 预览

<ComponentPreview>
  <BrutalShapeDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="brutal-shape" />

## 用法

### 基础图腾

`size` 指定边长，数值以像素为单位。容器较窄时图形等比缩小。需要固定边长时，可添加 `class="max-w-none"`。

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <BrutalShape name="star-8" :size="44" />
</template>
```

### 配色与描边定制

`color` 控制填充，`stroke` 控制描边。加粗时可向 `stroke-width` 传入数字、像素值或小于 100% 的百分比，组件会自动扩充视窗。使用 CSS 变量等动态长度时，视窗保持原尺寸。

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <BrutalShape name="lightning" :size="48" color="var(--brutal-primary)" />
        <BrutalShape name="diamond" :size="48" color="transparent" :stroke-width="6" />
    </div>
</template>
```

### 压角贴纸

用绝对定位把贴纸放到卡片的一角。给文字留出空间，图形下方的链接和按钮仍可点击。

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <div class="relative rounded-brutal border-3 border-brutal bg-brutal-bg p-4 pe-16 font-black wrap-anywhere">
        <BrutalShape name="seal-badge" :size="52" class="absolute end-1 top-1 rotate-12" />
        限量发行
    </div>
</template>
```

### 有含义的图形

当页面上没有其他文字表达同一信息时，为图形提供简短的名称。

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <BrutalShape name="pixel-heart" :decorative="false" aria-label="已收藏" />
</template>
```

## 图腾清单

| 分类 | 名称 |
|------|------|
| 爆炸多角星 Burst | `star-4` · `star-5` · `star-6` · `star-8` · `star-12` · `star-16` |
| 工业图章 Seal | `seal-saw-16` · `seal-cog-8` · `seal-scallop-8` · `seal-badge` |
| HUD 标定十字 Crosshair | `crosshair-plus` · `crosshair-target` · `crosshair-corner` |
| 8-Bit 像素 Pixel | `pixel-burst` · `pixel-heart` · `pixel-spark` |
| 符号图腾 Glyph | `lightning` · `heart` · `skull` · `thumb` · `diamond` |

从 `brutx-ui-vue/brutal-shape` 导入 `SHAPE_NAMES` 和 `getShapeCategory`，可以按名称遍历图形并查询分类。未知名称会跳过渲染并在控制台发出警告。

## API 参考

<ComponentApi name="brutal-shape" />

## 可访问性

- 装饰图形默认对读屏隐藏。若图形传达独立信息，设置 `:decorative="false"`，再用 `aria-label` 或 `aria-labelledby` 命名。
- 可点击图形放在带有名称的按钮内，保留图形的默认装饰语义。键盘焦点和指针事件由按钮处理。
