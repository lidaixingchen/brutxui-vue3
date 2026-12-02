---
title: CopyToClipboard 复制按钮
description: 带有强烈触感和物理拟真反馈的复制按钮组件，能够一键复制指定文本。
---

# CopyToClipboard 复制按钮

一键复制到剪贴板组件，当用户点击并成功复制时，按钮会在 2 秒内显示成功的物理压下状态及绿色徽标反馈。

## 预览

<ComponentPreview>
  <CopyToClipboardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="copy-to-clipboard" />

## 用法

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <CopyToClipboard text="pnpm install brutx-ui-vue" />
</template>
```

### 自定义展示插槽

默认插槽提供 `copied` 和 `failed`，可用于自定义成功和失败时的按钮内容。

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <CopyToClipboard text="Custom Text">
        <template #default="{ copied, failed }">
            <span>{{ failed ? '复制失败' : copied ? '成功啦！' : '点此复制' }}</span>
        </template>
    </CopyToClipboard>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 默认背景，标准前景色文字 |
| `primary` | Primary（珊瑚色）背景，高对比前景色 |
| `outline` | 透明背景，仅保留描边和阴影 |

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <CopyToClipboard text="default" variant="default" />
        <CopyToClipboard text="primary" variant="primary" />
        <CopyToClipboard text="outline" variant="outline" />
    </div>
</template>
```

## 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸，高度 `h-9`，内边距 `px-3`，字体 `text-sm` |
| `default` | 默认尺寸，高度 `h-11`，内边距 `px-5`，字体 `text-base` |
| `lg` | 大尺寸，高度 `h-14`，内边距 `px-7`，字体 `text-lg` |

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <CopyToClipboard text="sm" size="sm" />
        <CopyToClipboard text="default" size="default" />
        <CopyToClipboard text="lg" size="lg" />
    </div>
</template>
```

## 组合式函数

在自定义复制入口中，可从 `brutx-ui-vue` 或 `brutx-ui-vue/useClipboard` 导入 `useClipboard()`。返回类型 `UseClipboardReturn` 的只读 `state` 在 `idle`、`copied` 和 `failed` 之间切换，只读布尔值 `copied` 表示 `state` 是否为 `copied`。每次 `copy(text)` 返回的 Promise 都独立报告该次写入是否成功。

## API 参考

<span id="插槽"></span>

<ComponentApi name="copy-to-clipboard" />

::: tip 复制失败反馈
组件默认文案会在复制失败时切换为「复制失败」（可通过覆盖 locale `copyToClipboard.copyFailed` 自定义），并进入红色破坏态；屏幕阅读器经隐藏的 `role="status"` live region 播报成功/失败状态。每次发起复制时清空上一条反馈，界面只展示最近发起的尝试结果。成功和失败反馈的时长均由 `duration` 控制，到期后恢复默认内容。
:::

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <CopyToClipboard text="Custom Text">
        <template #default="{ copied, failed }">
            <span>{{ failed ? '复制失败' : copied ? '成功啦！' : '点此复制' }}</span>
        </template>
    </CopyToClipboard>
</template>
```

## 可访问性

- **键盘操作**：支持 `Enter` / `Space` 触发复制操作
- **ARIA 属性**：按钮包含复制状态的文本描述；成功/失败状态经隐藏的 `role="status"` live region 播报，按钮未聚焦时也可被屏幕阅读器感知
