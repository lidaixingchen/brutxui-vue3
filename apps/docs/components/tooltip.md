---
title: Tooltip 工具提示
description: 工具提示浮层组件，悬停或聚焦时快速展示辅助文本。
---

# Tooltip 工具提示

鼠标悬停或键盘聚焦时，用一段简短的文字补充说明。反色背景、粗边框和硬阴影使提示与触发器清晰分离。

## 预览

<ComponentPreview>
  <TooltipDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="tooltip" />

## 用法

### 基础用法

`TooltipProvider` 和 `TooltipContent` 来自 `brutx-ui-vue`。从 `reka-ui` 导入 `TooltipRoot` 并命名为 `Tooltip`，同时导入 `TooltipTrigger`。使用 `as-child` 让 `Button` 成为唯一的触发按钮。

```vue
<script setup lang="ts">
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'
</script>

<template>
    <TooltipProvider>
        <Tooltip>
            <TooltipTrigger as-child>
                <Button variant="outline">键盘提示</Button>
            </TooltipTrigger>
            <TooltipContent>按 Esc 关闭提示。</TooltipContent>
        </Tooltip>
    </TooltipProvider>
</template>
```

### 配合 Provider 使用

同一组提示可以共享一个 `TooltipProvider`。第一次悬停默认等待 400 毫秒。关闭后在 `skipDelayDuration` 内移到同组的另一个触发器，新提示会立即显示。

```vue
<script setup lang="ts">
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'
</script>

<template>
    <TooltipProvider>
        <div class="flex flex-wrap gap-4">
            <Tooltip>
                <TooltipTrigger as-child>
                    <Button variant="outline">仅自己可见</Button>
                </TooltipTrigger>
                <TooltipContent>只有你能查看这份草稿。</TooltipContent>
            </Tooltip>
            <Tooltip>
                <TooltipTrigger as-child>
                    <Button variant="secondary">团队可见</Button>
                </TooltipTrigger>
                <TooltipContent>团队成员可以查看和评论。</TooltipContent>
            </Tooltip>
        </div>
    </TooltipProvider>
</template>
```

### 触发延迟

`delayDuration` 以毫秒为单位。这里将共享延迟设为零，再给第二个提示单独设置较长的延迟。示例将跳过等待的时间窗口设为零，方便逐个对比。键盘聚焦时，两者都会立即显示。

```vue
<script setup lang="ts">
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'

const longDelay = 1500
</script>

<template>
    <TooltipProvider :delay-duration="0" :skip-delay-duration="0">
        <div class="flex flex-wrap gap-4">
            <Tooltip>
                <TooltipTrigger as-child>
                    <Button variant="outline">立即显示</Button>
                </TooltipTrigger>
                <TooltipContent>悬停后立即显示。</TooltipContent>
            </Tooltip>
            <Tooltip :delay-duration="longDelay">
                <TooltipTrigger as-child>
                    <Button variant="outline">长延迟</Button>
                </TooltipTrigger>
                <TooltipContent>悬停 1.5 秒后显示。</TooltipContent>
            </Tooltip>
        </div>
    </TooltipProvider>
</template>
```

### 受控模式

`v-model:open` 同步打开状态。打开前，触发器会在点击时取消等待中的悬停计时。打开后，通过 `disable-closing-trigger` 将关闭操作交给按钮。触屏可以点按查看，再次点按关闭。页面预览也采用这种交互。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'

const open = ref(false)
</script>

<template>
    <TooltipProvider>
        <Tooltip v-model:open="open" :disable-closing-trigger="open">
            <TooltipTrigger as-child>
                <Button variant="outline" :pressed="open" @click="open = !open">
                    格式说明
                </Button>
            </TooltipTrigger>
            <TooltipContent>日期格式为年、月、日。</TooltipContent>
        </Tooltip>
        <p role="status">{{ open ? '提示已打开' : '提示已关闭' }}</p>
    </TooltipProvider>
</template>
```

## 局部主题

`TooltipContent` 继承触发器作用域的主题预设、暗色模式和 `--brutal-*` 令牌，保持前景色作为背景、背景色作为文字色的反色样式。内容传送到 `body` 或通过 `to` 指定的容器时，祖先主题类名和内联令牌的变化会同步到已打开的面板。

内容面板自身的 `class` 和内联令牌可覆盖继承值。详见[主题与令牌](/guide/theme#弹层的局部主题)。

## 子组件

| 组件 | 说明 |
|------|------|
| `TooltipProvider` | 上下文提供者（必需的祖先组件） |
| `Tooltip` | 示例中为 `reka-ui` 的 `TooltipRoot` 起的别名 |
| `TooltipTrigger` | 悬停或聚焦时打开工具提示的元素 |
| `TooltipContent` | 工具提示内容面板 |

## API 组成

本库封装的 `TooltipProvider` 和 `TooltipContent` 属性见下方 API 参考。以下表格列出 Reka UI 根组件和触发器的属性。

### TooltipProvider

为后代工具提示提供共享配置。可以通过 `content` 设置统一的定位选项，例如 `:content="{ sideOffset: 12, collisionPadding: 16 }"`。

### Tooltip

`reka-ui` 的 `TooltipRoot` 管理单个工具提示的状态。

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `defaultOpen` | `boolean` | — | 非受控模式下的初始打开状态 |
| `open` | `boolean` | — | 受控的打开状态 |
| `delayDuration` | `number` | 继承（默认 400 毫秒） | 单独设置悬停延迟，覆盖最近的 Provider 配置 |
| `disableHoverableContent` | `boolean` | — | 继承自 Provider，可单独覆盖 |
| `disableClosingTrigger` | `boolean` | `false` | 为 `true` 时，点击触发元素不会关闭工具提示 |
| `disabled` | `boolean` | `false` | 为 `true` 时，禁用此工具提示 |
| `ignoreNonKeyboardFocus` | `boolean` | `false` | 为 `true` 时，仅键盘聚焦才触发 |

### TooltipTrigger

触发器组件，悬停或聚焦时打开工具提示。

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `as` | `string \| Component` | `'button'` | 渲染的元素类型 |
| `asChild` | `boolean` | — | 将样式渲染到子元素上 |

### TooltipContent

工具提示内容面板，使用新粗野主义风格。默认通过 Portal 渲染到 `body`。内容高度会适配触发器当前一侧的可用视口空间，超出部分可在面板内滚动；空间不足时仍由碰撞处理调整显示方向，短内容保持自然高度。

`sideOffset` 和 `collisionPadding` 优先使用面板自身的值，省略时使用最近的 `TooltipProvider` 的 `content` 配置，对应项也省略时默认为 `6` 像素。`0` 是有效值。当面板和 Provider 都使用对象设置 `collisionPadding` 时，面板指定的方向覆盖对应方向，其余方向沿用 Provider 的值。

## Reka UI 原语事件

### Tooltip

| 事件 | 参数 | 说明 |
|------|------|------|
| `update:open` | `value: boolean` | 打开状态变化时触发 |

### TooltipContent

| 事件 | 参数 | 说明 |
|------|------|------|
| `escapeKeyDown` | `KeyboardEvent` | 按下 Escape 键时触发，可阻止默认行为 |
| `pointerDownOutside` | `Event` | 在外部按下指针时触发，可阻止默认行为 |

## Reka UI 原语插槽

### Tooltip

| 插槽 | 作用域 | 说明 |
|------|--------|------|
| `default` | `{ open: boolean }` | 作用域插槽，提供当前打开状态 |

### TooltipTrigger / TooltipContent

| 插槽 | 作用域 | 说明 |
|------|--------|------|
| `default` | — | 默认插槽内容 |

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="tooltip" />

## 可访问性

- 用 Tab 聚焦触发器时立即显示提示，按 Escape 关闭后焦点保留在触发器上。
- 提示打开时，触发器通过 `aria-describedby` 关联提示内容。可在 `TooltipContent` 上设置 `ariaLabel` 补充更清晰的朗读描述。
- `ignoreNonKeyboardFocus` 将聚焦触发限制在符合 `:focus-visible` 的元素上，鼠标悬停仍然可用。
- 触屏用户需要的关键信息应在页面上直接可见。包含操作、链接或输入框时，使用可主动打开的 [Popover 弹出层](./popover)。
