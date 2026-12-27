---
title: Brutalist Hero 英雄区
description: 新粗野主义风格的 Hero 区段，适用于落地页，包含标题、副标题、CTA 按钮和装饰性代码预览卡片。
---

# Brutalist Hero 英雄区

新粗野主义风格的 Hero 区段，适用于落地页，包含标题、副标题、CTA 按钮和装饰性代码预览卡片。

## 预览

<ComponentPreview>
  <BrutalistHeroDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="brutalist-hero" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { BrutalistHero } from 'brutx-ui-vue'

const selection = ref<'new' | 'templates'>()
</script>

<template>
    <BrutalistHero
        title="搭建你的第一个工作区"
        subtitle="为项目选择一个起点。"
        primary-cta-text="新建项目"
        secondary-cta-text="浏览模板"
        @primary-cta="selection = 'new'"
        @secondary-cta="selection = 'templates'"
    />
    <p role="status">
        <template v-if="selection === 'new'">下一步，为工作区命名。</template>
        <template v-if="selection === 'templates'">可以选择仪表盘或项目看板。</template>
    </p>
</template>
```

## Props

### BrutalistHero

| 属性 | 类型 | 默认值 | 说明 |
| ---- | ---- | ------ | ---- |
| `title` | `string` | locale: `brutalistHero.title` | 标题文本 |
| `subtitle` | `string` | — | 副标题文本 |
| `primaryCtaText` | `string` | locale: `brutalistHero.primaryCtaText` | 主 CTA 按钮文本 |
| `secondaryCtaText` | `string` | locale: `brutalistHero.secondaryCtaText` | 次 CTA 按钮文本 |
| `iconSize` | `IconSize` | `lg` | 主操作图标尺寸 |
| `class` | `string` | — | 自定义样式类 |

## 事件

| 事件 | 参数 | 说明 |
| ---- | ---- | ---- |
| `primaryCta` | — | 点击主 CTA 按钮时触发 |
| `secondaryCta` | — | 点击次 CTA 按钮时触发 |

## 插槽

| 插槽 | 说明 |
| ---- | ---- |
| `terminal` | 替换右侧代码预览卡片的内容。默认展示 brutxui CLI 安装演示，复用到其他项目时可传入自定义终端/代码内容 |

## 可访问性

- **键盘操作**：支持 `Tab` 在按钮间导航，`Enter` 触发操作
- **ARIA 属性**：按钮使用语义化 `<button>` 标签
- **焦点管理**：按钮按逻辑顺序排列
