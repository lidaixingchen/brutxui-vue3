---
title: Label 标签
description: 关联表单项的文本标签，支持禁用状态与点击聚焦特性。
---

# Label 标签

新粗野主义风格的标签组件，用于表单字段，支持变体。

## 预览

<ComponentPreview>
  <LabelDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="label" />

## 用法

```vue
<script setup>
import { useId } from 'vue'
import { Label, Input } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex flex-col gap-2">
        <Label :for="id">邮箱</Label>
        <Input :id="id" type="email" placeholder="you@example.com" />
    </div>
</template>
```

### 必填标记

给 `Label` 设置 `required` 会在文字末尾显示星号。请同时给关联的表单控件设置 `required`，让浏览器识别必填项并在提交时校验。

```vue
<script setup>
import { useId } from 'vue'
import { Label, Input } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex flex-col gap-2">
        <Label :for="id" required>用户名</Label>
        <Input :id="id" required placeholder="请输入用户名" />
    </div>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 标准前景色文字 |
| `error` | Destructive（红色）文字 |
| `success` | Success（绿色）文字 |
| `muted` | 柔和前景色文字 |

## 尺寸

| 尺寸 | 字体大小 | 行高 |
|------|----------|------|
| `sm` | `text-xs` | `leading-snug` |
| `default` | `text-sm` | `leading-snug` |
| `lg` | `text-base` | `leading-snug` |

```vue
<script setup>
import { Label } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Label size="sm">小号标签</Label>
        <Label size="default">默认标签</Label>
        <Label size="lg">大号标签</Label>
    </div>
</template>
```

## API 参考

<span id="插槽"></span>

<ComponentApi name="label" />

## 可访问性

Label 组件渲染为 HTML `<label>` 元素。当使用 `for` 属性时，它会关联到匹配的表单控件，从而改善无障碍性和点击聚焦行为。

- 在关联控件上设置 `required`，支持自定义必填语义的控件也可使用 `aria-required="true"`。
- 必填标记 `*` 被标记为 `aria-hidden="true"`，避免屏幕阅读器重复朗读
- 传入 `disabled` 可显式显示禁用标签状态并设置 `aria-disabled="true"`；组件也保留 `peer-disabled` 样式支持
