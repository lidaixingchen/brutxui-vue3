---
title: Separator 分隔线
description: 分隔线组件，用于在粗野主义布局中进行模块化视觉分割。
---

# Separator 分隔线

用水平线分组段落，用竖线隔开并排内容。需要说明分组时，可以在线段之间放一段简短文字。

## 预览

<ComponentPreview>
  <SeparatorDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="separator" />

## 用法

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-3">
        <p>海报印单 #024</p>
        <Separator />
        <p>双色丝网印刷</p>
    </div>
</template>
```

### 方向

分隔线默认水平铺满容器。

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <Separator orientation="horizontal" />
</template>
```

垂直分隔线沿父容器的高度延伸。工具栏等并排布局可以用 `flex` 安排两侧内容。

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex h-8 items-center gap-3">
        <span>A3</span>
        <Separator orientation="vertical" />
        <span>24 张</span>
    </div>
</template>
```

### 文字分隔线

将简短标签放到默认插槽。水平分隔线把文字放在左右两段之间，竖线把文字放在上下两段之间。

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <Separator variant="primary" size="lg" :decorative="false">印制规格</Separator>
</template>
```

竖向排列时，为标签和线段留出足够的高度。

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-h-20 items-center justify-center gap-3">
        <span>自取</span>
        <Separator orientation="vertical" variant="muted" size="sm">或</Separator>
        <span>寄送</span>
    </div>
</template>
```

`class` 作用于线条。带文字时，两段线条共用这组样式。可以在插槽内容上单独设置文字样式。

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 前景色（`bg-brutal-fg`） |
| `primary` | 主色与前景色混合，突出主要分组 |
| `muted` | 次要文字色（`bg-brutal-muted-foreground`） |

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Separator variant="default" />
        <Separator variant="primary" />
        <Separator variant="muted" />
    </div>
</template>
```

## 尺寸

| 尺寸 | 粗细 |
|------|------|
| `sm` | `2px` |
| `default` | `var(--brutal-border-width, 3px)` |
| `lg` | `5px` |

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Separator size="sm" />
        <Separator size="default" />
        <Separator size="lg" />
    </div>
</template>
```

## API 参考

<span id="插槽"></span>

<ComponentApi name="separator" />

## 可访问性

- 默认的装饰线保留可见文字，线条本身不会被当作分组边界朗读。
- 需要表达分组边界时，设置 `:decorative="false"`。分隔线会提供 `separator` 角色和方向，默认用插槽文字命名。
- 可以用 `aria-labelledby` 引用现有标题，或用 `aria-label` 指定名称。把按钮和链接放在分隔线两侧。
