---
title: CopyToClipboard 复制按钮
description: 复制指定文本，提示操作结果，支持自定义按钮文案和图标。
---

# CopyToClipboard 复制按钮

点击按钮将文本复制到剪贴板。成功或失败时，按钮默认显示两秒反馈。浏览器缺少剪贴板写入能力时，按钮自动禁用。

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
    <CopyToClipboard text="pnpm add brutx-ui-vue" />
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
| `sm` | 小号，最小高度 `min-h-9`，字号 `text-sm` |
| `default` | 中号，最小高度 `min-h-11`，字号 `text-base` |
| `lg` | 大号，最小高度 `min-h-14`，字号 `text-lg` |

长文案会在可用宽度内换行。中号和大号按钮还会在窄栏里缩小两侧留白。如需固定高度，可同时传入 `min-h-0` 和目标高度类，并检查各语言下最长的文案是否能完整显示。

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

在自定义复制入口中，可从 `brutx-ui-vue` 或 `brutx-ui-vue/useClipboard` 导入 `useClipboard()`。在组件内，`isSupported` 在挂载后反映剪贴板写入能力，首帧为 `false`。在组件外调用时会立即检测。返回类型 `UseClipboardReturn` 的只读 `state` 在 `idle`、`copied` 和 `failed` 之间切换，只读布尔值 `copied` 表示 `state` 是否为 `copied`。每次 `copy(text)` 返回的 Promise 都独立报告该次写入是否成功。

## API 参考

<span id="插槽"></span>

<ComponentApi name="copy-to-clipboard" />

::: tip 复制结果
默认失败文案来自语言包的 `copyToClipboard.copyFailed`。再次复制或更换 `text` 都会清空反馈，稍后才完成的旧写入不会覆盖新状态。最近一次操作的结果显示 `duration` 毫秒。
:::

## 可访问性

- 按下 `Enter` 或 `Space` 复制。内容尚未准备好时可用 `disabled` 禁用按钮。
- 只显示图标时，用 `aria-label` 说明复制对象。需要补充说明时，可用 `aria-describedby` 关联对应文本。
- 复制结果通过独立的 `role="status"` 区域播报，使用自定义插槽时也会保留。
