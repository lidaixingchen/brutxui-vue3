---
title: Badge 徽标
description: 徽标组件，用于显示状态、分类标签，提供高对比度的亮色或暗色视觉。
---

# Badge 徽标

用粗边框、实色或柔和底色标记状态与分类。需要用户移除条件时，可以在徽标末端提供关闭按钮。

## 预览

<ComponentPreview>
  <BadgeDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="badge" />

## 用法

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge>草稿</Badge>
        <Badge variant="primary">待审</Badge>
        <Badge variant="success">已发布</Badge>
    </div>
</template>
```

### 圆点指示器

`dot` 在文字前方显示继承前景色的圆点。圆点和文字的间距随尺寸调整，也会跟随文字方向翻转。

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge dot>在线</Badge>
        <Badge variant="success" dot>可用</Badge>
        <Badge variant="danger" dot>离线</Badge>
    </div>
</template>
```

### 脉冲动画

`pulse` 会同时显示圆点和脉冲动画。配合可见的状态文字，用户减少动效后仍能读懂信息。

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge variant="success" pulse>同步中</Badge>
        <Badge variant="primary" pulse>直播中</Badge>
    </div>
</template>
```

### 可关闭徽标

`closable` 在末端显示关闭按钮。监听 `close` 更新列表，关闭操作的点击事件会在按钮处停止冒泡。

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { Button } from 'brutx-ui-vue/button'

const all = ['Vue', 'TypeScript', 'Tailwind CSS']
const tags = ref([...all])
const group = ref<HTMLElement | null>(null)

async function restore() {
    tags.value = [...all]
    await nextTick()
    group.value?.querySelector('button')?.focus()
}
</script>

<template>
    <div ref="group" class="flex flex-wrap items-center gap-3">
        <Badge
            v-for="tag in tags"
            :key="tag"
            variant="primary"
            closable
            @close="tags = tags.filter(item => item !== tag)"
        >
            {{ tag }}
        </Badge>
        <Button type="button" size="sm" variant="outline" :disabled="tags.length === all.length" @click="restore">
            恢复全部
        </Button>
    </div>
</template>
```

### 图标插槽

通过 `icon` 插槽放置图标。条件图标消失时，其间距也会一起消失。

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
import { CheckCircle, AlertTriangle } from '@lucide/vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge variant="success">
            <template #icon><CheckCircle class="size-3.5" aria-hidden="true" /></template>
            已完成
        </Badge>
        <Badge variant="danger-subtle">
            <template #icon><AlertTriangle class="size-3.5" aria-hidden="true" /></template>
            需要检查
        </Badge>
    </div>
</template>
```

### 组合使用

这里的关闭按钮使用 `close-aria-label` 提供完整名称。撤销操作后，可在同一位置恢复条件。

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { Button } from 'brutx-ui-vue/button'
import { Star } from '@lucide/vue'

const visible = ref(true)
const group = ref<HTMLElement | null>(null)

async function restore() {
    visible.value = true
    await nextTick()
    group.value?.querySelector('button')?.focus()
}
</script>

<template>
    <div ref="group">
        <Badge
            v-if="visible"
            variant="accent"
            closable
            close-aria-label="移除收藏筛选"
            @close="visible = false"
        >
            <template #icon><Star class="size-3.5" aria-hidden="true" /></template>
            已收藏
        </Badge>
        <Button v-else type="button" size="sm" @click="restore">恢复收藏筛选</Button>
    </div>
</template>
```

## 变体

| 变体 | 效果 |
| --- | --- |
| `default` | 基础背景与硬阴影 |
| `primary` / `secondary` / `accent` | 主题色填充 |
| `danger` / `success` | 危险与成功状态 |
| `outline` | 透明底色与粗边框 |
| `primary-subtle` / `secondary-subtle` / `accent-subtle` | 柔和的主题色底纹 |
| `danger-subtle` / `success-subtle` / `info-subtle` | 柔和的状态底色 |

## 尺寸

| 尺寸 | 内边距 | 字体大小 |
| ---- | ------ | -------- |
| `sm` | `px-2 py-0.5` | `text-xs` |
| `default` | `px-3 py-1` | `text-sm` |
| `lg` | `px-4 py-1.5` | `text-base` |

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge variant="primary" size="sm">小号</Badge>
        <Badge variant="primary">默认</Badge>
        <Badge variant="primary" size="lg">大号</Badge>
    </div>
</template>
```

## 导出类型

组件同时导出 `badgeVariants` 工具函数，可在自定义组件中复用 Badge 的样式变体：

```ts
import { badgeVariants } from 'brutx-ui-vue/badge'

// 返回组合后的 Tailwind 类名字符串
const classes = badgeVariants({ variant: 'primary', size: 'sm' })
```

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="badge" />

## 可访问性

- 关闭按钮支持 Enter 和空格键。默认名称由本地化的关闭文案和徽标文字组成。仅显示图标时请通过 `close-aria-label` 命名。
- 移除当前徽标后，焦点会优先移到下一个可用的关闭按钮，再尝试前一个。可以在同一个容器中提供恢复入口，方便键盘用户清空后继续操作。
- 系统偏好减少动态效果时，圆点保持静止。
