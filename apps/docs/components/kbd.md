---
title: Kbd 键盘按键
description: 用带粗描边的原生键帽标注按键和快捷键组合。
---

# Kbd 键盘按键

用 `Kbd` 标记用户要按的键，例如保存文件时用到的 Ctrl + S。组件渲染原生 `<kbd>`，快捷键的监听和执行由应用负责。

## 预览

<ComponentPreview>
  <KbdDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="kbd" />

## 用法

```vue
<script setup lang="ts">
import { Kbd } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-center gap-2">
        <span>保存文件</span>
        <Kbd>
            <span aria-hidden="true">⌘</span>
            <span class="sr-only">Command</span>
        </Kbd>
        <span>+</span>
        <Kbd variant="primary">S</Kbd>
    </div>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 中性背景，标准前景色文字 |
| `primary` | Primary（珊瑚色）背景，高对比前景色 |
| `secondary` | Secondary（薄荷青）背景 |
| `accent` | Accent（黄色）背景 |
| `backlit` | 黑色背景与 accent 色文字，呈现背光键帽效果 |

```vue
<script setup lang="ts">
import { Kbd } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-center gap-3">
        <Kbd size="sm">Esc</Kbd>
        <Kbd variant="primary">Enter</Kbd>
        <Kbd variant="secondary">Tab</Kbd>
        <Kbd variant="accent" size="lg">Space</Kbd>
        <Kbd variant="backlit">Fn</Kbd>
    </div>
</template>
```

## 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸，适合内联紧凑场景 |
| `md` | 默认尺寸 |
| `lg` | 大尺寸，适合独立展示 |

## API 参考

<span id="插槽"></span>

<ComponentApi name="kbd" />

## 可访问性

- 用完整的文字说明操作。只显示 `⌘` 等符号时，给读屏用户提供对应的按键名，例如 `Command`。
- 每个按键单独标记。让组合键容器允许换行，长按键名会在键帽内折行。
- 键帽用于提示。需要点击或聚焦执行操作时，使用带操作名称的 `Button`，并把快捷键放在名称旁。
