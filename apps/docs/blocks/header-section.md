---
title: Header Section
description: 页面顶部导航栏区块，含 Logo、导航链接、CTA 按钮和移动端抽屉菜单。
---

# Header Section 顶部导航

新粗野主义风格的页面顶部导航栏，包含 Logo 文本、导航链接、CTA 按钮和响应式移动端 Sheet 抽屉菜单。

## 预览

<ComponentPreview>
  <HeaderSectionDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="header-section" />

## 用法

跳转到其他页面时填写 `href`。省略该属性时，组件渲染按钮，用于执行当前页面的操作。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { HeaderSection, type NavItem } from 'brutx-ui-vue'

const navItems: NavItem[] = [
    { label: '功能' },
    { label: '定价' },
    { label: '文档' },
]
const selected = ref(navItems[0].label)
</script>

<template>
    <HeaderSection
        :nav-items="navItems"
        cta-text="注册"
        @nav-click="selected = navItems[$event].label"
        @cta-click="selected = '注册'"
    />
    <p role="status">当前页面 {{ selected }}</p>
</template>
```

## 数据类型

### NavItem

```ts
interface NavItem {
    label: string
    href?: string
}
```

## Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `logoText` | `string` | `BrutxUI` | Logo 显示文本 |
| `navItems` | `NavItem[]` | `[]` | 导航链接项数组 |
| `ctaText` | `string` | locale: `headerSection.defaultCtaText` | CTA 按钮文本 |
| `iconSize` | `IconSize` | `lg` | 导航图标尺寸 |
| `class` | `string` | — | 自定义 CSS 类名 |

## 事件

| 事件         | 参数               | 说明                                 |
| ------------ | ------------------ | ------------------------------------ |
| `cta-click`  | `[]`               | 点击 CTA 按钮时触发                  |
| `nav-click`  | `[index: number]`  | 点击导航链接时触发，参数为链接索引   |

## 插槽

| 插槽      | 作用域 | 说明               |
| --------- | ------ | ------------------ |
| `header`  | —      | 替换 Logo 区域     |
| `default` | —      | 替换导航链接区域   |
| `footer`  | —      | 替换 CTA 按钮区域  |

## 可访问性

- 使用语义化 `<header>` 元素作为根节点，作为页面顶部地标区域
- 桌面端导航使用 `<nav>` 包裹；移动端菜单按钮配有 `sr-only` 文本标签，屏幕阅读器可朗读
- 移动菜单展开后，容器切换到桌面布局时会关闭菜单，并将焦点移到对应的桌面导航项或可用操作。
- 移动端菜单由 reka-ui 的 `DialogRoot` + `SheetContent` 实现，自动处理焦点陷阱、`Escape` 关闭与 `aria-modal` 状态
- 菜单内含 `SheetTitle` / `SheetDescription`，为对话框提供可被辅助设备朗读的标题与说明
