---
title: VirtualScroll 虚拟滚动
description: 基于 @tanstack/vue-virtual 的高性能虚拟滚动组件，适用于大数据列表。
---

# VirtualScroll 虚拟滚动

基于 `@tanstack/vue-virtual` 封装的虚拟滚动组件，适用于大数据列表的高性能滚动场景。只渲染可视区域内的元素，大幅提升长列表的渲染性能。

> **注意：** 该组件以动态导入方式依赖 `@tanstack/vue-virtual`，属于可选依赖。若未安装，组件会显示提示信息而非报错。安装方式：`pnpm add @tanstack/vue-virtual`

## 预览

<ComponentPreview>
  <VirtualScrollDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="virtual-scroll" />

## 用法

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 10000
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    name: `项目 ${index + 1}`,
}))
</script>

<template>
    <VirtualScroll :items="items" dynamic-height aria-label="项目列表">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
</template>
```

### 斑马纹列表

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 10000
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    name: `项目 ${index + 1}`,
}))
</script>

<template>
    <VirtualScroll variant="striped" size="lg" :items="items" dynamic-height aria-label="条纹列表">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
</template>
```

### 加载更多

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { VirtualScroll } from 'brutx-ui-vue'

const PAGE_SIZE = 30
const TOTAL_ITEMS = 120
const count = ref(PAGE_SIZE)
const items = computed(() => Array.from({ length: count.value }, (_, index) => ({
    id: index,
    name: `项目 ${index + 1}`,
})))

function loadMore() {
    count.value = Math.min(count.value + PAGE_SIZE, TOTAL_ITEMS)
}
</script>

<template>
    <VirtualScroll @scroll-end="loadMore" :items="items" dynamic-height aria-label="分页记录">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
    <p role="status">已显示 {{ count }} / {{ TOTAL_ITEMS }}</p>
</template>
```

### 空状态

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const items: { id: number, name: string }[] = []
</script>

<template>
    <VirtualScroll :items="items" dynamic-height aria-label="搜索结果">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
        <template #empty>
            <p class="p-4 text-center">暂无搜索结果</p>
        </template>
    </VirtualScroll>
</template>
```

### 带边框的列表

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 200
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    email: `member-${index + 1}@example.com`,
    name: `成员 ${index + 1}`,
}))
</script>

<template>
    <VirtualScroll variant="bordered" :items="items" dynamic-height aria-label="成员目录">
        <template #default="{ item }">
            <div class="min-w-0 wrap-anywhere px-4 py-3">
                <p class="font-bold">{{ item.name }}</p>
                <p class="text-sm text-brutal-muted-foreground">{{ item.email }}</p>
            </div>
        </template>
    </VirtualScroll>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 默认样式 |
| `striped` | 斑马纹（偶数行背景色） |
| `bordered` | 带底部边框 |

## 尺寸

| 尺寸 | 最大高度 |
|------|----------|
| `sm` | `max-h-64` (16rem) |
| `default` | `max-h-96` (24rem) |
| `lg` | `max-h-[32rem]` |
| `xl` | `max-h-[48rem]` |
| `full` | `max-h-full`（依赖父容器提供确定高度，如 `h-screen`/`h-96`） |

## 数据类型

```ts
interface VirtualScrollItem {
    id?: string | number
    [key: string]: unknown
}
```

## 程序化控制

通过 `ref` 获取列表后即可调用 `scrollToIndex(index)`。有数据时，列表在加载期间会保留最后一次定位请求，待内容渲染后按当前数据长度将索引限制在有效范围内。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 10000
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    name: `项目 ${index + 1}`,
}))
const listRef = ref<{ scrollToIndex: (index: number) => void } | null>(null)

function jumpToMiddle() {
    listRef.value?.scrollToIndex(Math.floor(items.length / 2))
}
</script>

<template>
    <Button type="button" @click="jumpToMiddle">跳转到中间</Button>
    <VirtualScroll ref="listRef" :items="items" dynamic-height aria-label="跳转示例">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
</template>
```

## API 参考

<span id="暴露的-api"></span>
<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="virtual-scroll" />

## 可访问性

- **ARIA 属性**：使用 `role="list"` 和 `role="listitem"` 语义化标记；支持 `aria-setsize` 和 `aria-posinset` 属性
- 列表出现滚动条时，可用 `Tab` 聚焦，用方向键或 `Page Up` 和 `Page Down` 滚动。用 `aria-label` 或 `aria-labelledby` 为各列表命名。
- 用作表格的滚动区域时，`role="rowgroup"` 让 `Tab` 直接进入行内控件。表体只有文本时，可滚动区域本身会进入键盘顺序。

## 常见问题

**Q: 列表项高度不固定时，虚拟滚动会出现跳动怎么办？**

文字会换行或条目高度不一致时，启用 `dynamic-height`。此时 `item-height` 用作测量前的估值。使用固定行高时，`item-height` 应等于包含内边距和边框在内的实际高度。

**Q: 安装后组件显示提示信息而非正常渲染，是什么原因？**

A: `VirtualScroll` 依赖 `@tanstack/vue-virtual`，属于可选依赖。如果未安装该包，组件会显示安装提示而非报错。请执行 `pnpm add @tanstack/vue-virtual` 安装依赖后重新启动项目。

**Q: 滚动到底部时 `scroll-end` 事件没有触发？**

A: 容器需要有可滚动的纵向内容。`scrollEndThreshold` 为正值时，向下滚动到剩余距离小于该值即发出事件。设为 `0` 时，滚动到达底部才发出。离开底部范围后，再次进入可重新触发。
