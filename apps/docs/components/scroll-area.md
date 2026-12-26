---
title: Scroll Area 滚动区域
description: 自定义滚动区域组件，提供符合新粗野主义外观的厚滚动条。
---

# Scroll Area 滚动区域

基于 reka-ui 的 ScrollArea 原语构建的新粗野主义风格滚动区域，带有自定义滚动条样式。

## 预览

<ComponentPreview>
  <ScrollAreaDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="scroll-area" />

## 用法

```vue
<script setup lang="ts">
import { ScrollArea } from 'brutx-ui-vue'

const TAG_COUNT = 24
</script>

<template>
    <ScrollArea viewport-label="标签列表" class="h-72 w-full max-w-48 border-3 border-brutal">
        <div class="space-y-1 p-4">
            <div v-for="tag in TAG_COUNT" :key="tag" class="text-sm font-medium">
                标签 {{ tag }}
            </div>
        </div>
    </ScrollArea>
</template>
```

### 水平滚动

```vue
<script setup lang="ts">
import { ScrollArea, ScrollBar } from 'brutx-ui-vue'

const ARTWORK_COUNT = 6
</script>

<template>
    <ScrollArea viewport-label="画廊" class="w-full max-w-96 border-3 border-brutal">
        <div class="flex w-max gap-4 p-4">
            <div
                v-for="artwork in ARTWORK_COUNT"
                :key="artwork"
                class="flex h-48 w-40 items-center justify-center border-3 border-brutal bg-brutal-muted font-black"
            >
                作品 {{ artwork }}
            </div>
        </div>
        <ScrollBar orientation="horizontal" />
    </ScrollArea>
</template>
```

## 变体

控制滚动条轨道与滑块的配色。`ScrollArea` 为默认垂直滚动条预留空间，滚动条显隐时内容宽度保持稳定。手动添加的水平滚动条需在 `ScrollBar` 上单独设置变体。

| 变体 | 轨道 | 滑块 |
|------|------|------|
| `default` | `bg-brutal-bg` | `bg-brutal-fg` |
| `primary` | `bg-brutal-primary` | `bg-brutal-primary-foreground` |
| `accent` | `bg-brutal-accent` | `bg-brutal-accent-foreground` |

```vue
<script setup lang="ts">
import { ScrollArea } from 'brutx-ui-vue'

const TAG_COUNT = 24
</script>

<template>
    <ScrollArea variant="primary" viewport-label="标签列表" class="h-72 w-full max-w-48 border-3 border-brutal">
        <div class="space-y-1 p-4">
            <div v-for="tag in TAG_COUNT" :key="tag" class="text-sm font-medium">
                标签 {{ tag }}
            </div>
        </div>
    </ScrollArea>
</template>
```

## 尺寸

控制滚动条粗细（通过 `--scroll-thickness` 令牌）。

| 尺寸 | 粗细 |
|------|------|
| `sm` | `0.5rem` |
| `default` | `0.75rem` |
| `lg` | `1rem` |

```vue
<script setup lang="ts">
import { ScrollArea } from 'brutx-ui-vue'

const TAG_COUNT = 24
</script>

<template>
    <ScrollArea size="lg" viewport-label="标签列表" class="h-72 w-full max-w-48 border-3 border-brutal">
        <div class="space-y-1 p-4">
            <div v-for="tag in TAG_COUNT" :key="tag" class="text-sm font-medium">
                标签 {{ tag }}
            </div>
        </div>
    </ScrollArea>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `ScrollArea` | 根可滚动容器 |
| `ScrollBar` | 自定义滚动条（默认垂直，支持水平） |

## API 参考

<span id="scrollarea"></span>
<span id="scrollbar"></span>
<span id="插槽"></span>

<ComponentApi name="scroll-area" />

## 可访问性

- **键盘操作**：支持键盘方向键、Page Up/Down、Home/End 键滚动内容
- **ARIA 属性**：滚动区域自动设置 `role="region"` 和 `aria-label`，滚动条设置适当的 ARIA 属性
- **滚动条交互**：滚动条滑块支持鼠标拖拽和键盘操作，具有可见的焦点指示器
- **内容溢出**：当内容溢出时，屏幕阅读器能够识别可滚动区域并提供导航提示
