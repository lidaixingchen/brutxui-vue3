---
title: Footer Section
description: 页面底部信息栏区块，含 Logo、描述、链接组和版权声明。
---

# Footer Section 底部信息栏

新粗野主义风格的页面底部信息栏，包含 Logo 文本、描述、链接组和版权声明。

## 预览

<ComponentPreview>
  <FooterSectionDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="footer-section" />

## 用法

跳转到其他页面时填写 `href`。省略该属性时，组件渲染按钮，用于执行当前页面的操作。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { FooterSection, type FooterLinkGroup } from 'brutx-ui-vue'

const linkGroups: FooterLinkGroup[] = [
    {
        title: '产品',
        links: [{ label: '功能' }, { label: '定价' }],
    },
    {
        title: '支持',
        links: [{ label: '帮助中心' }, { label: '联系我们' }],
    },
]
const selected = ref('')

function selectLink({ groupIndex, linkIndex }: { groupIndex: number, linkIndex: number }) {
    selected.value = linkGroups[groupIndex].links[linkIndex].label
}
</script>

<template>
    <FooterSection :link-groups="linkGroups" @link-click="selectLink" />
    <p role="status">{{ selected }}</p>
</template>
```

## 数据类型

```ts
interface FooterLinkGroup {
    title: string
    links: [FooterLink, ...FooterLink[]]
}

interface FooterLink {
    label: string
    href?: string
}
```

## Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `logoText` | `string` | `BrutxUI` | Logo 文本 |
| `description` | `string` | locale: `footerSection.defaultDescription` | 描述文本 |
| `linkGroups` | `FooterLinkGroup[]` | `[]` | 链接组数据 |
| `copyright` | `string` | locale: `footerSection.defaultCopyright` | 版权声明文本 |
| `class` | `string` | — | 自定义类名 |

## 事件

| 事件         | 参数                                        | 说明               |
| ------------ | ------------------------------------------- | ------------------ |
| `link-click` | `{ groupIndex: number; linkIndex: number; event: MouseEvent }` | 链接被点击时触发，可在回调中调用 `event.preventDefault()` 拦截原生导航 |

## 插槽

| 插槽      | 作用域 | 说明                 |
| --------- | ------ | -------------------- |
| `header`  | —      | 替换 Logo 和描述区域 |
| `default` | —      | 替换链接组区域       |
| `footer`  | —      | 替换版权声明区域     |

## 可访问性

- 使用语义化 `<footer>` 元素作为根节点，便于屏幕阅读器识别为页脚地标区域
- 每个链接分组使用 `<h3>` 标题，便于辅助设备按组导航
- 链接组内使用 `<ul>`/`<li>` 列表结构，正确表达项目之间的并列关系
- 外链渲染为原生 `<a>` 元素，内部操作渲染为 `<Button>`，键盘与焦点行为均符合各自规范
