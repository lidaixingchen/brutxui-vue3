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
<script setup>
import { VirtualScroll } from 'brutx-ui-vue'

const items = Array.from({ length: 10000 }, (_, i) => ({
    id: i,
    name: `项目 ${i + 1}`,
}))
</script>

<template>
    <VirtualScroll :items="items" :item-height="48">
        <template #default="{ item, index }">
            <div class="p-4 border-b-2 border-brutal">
                {{ item.name }}
            </div>
        </template>
    </VirtualScroll>
</template>
```

### 斑马纹列表

```vue
<VirtualScroll
    :items="items"
    variant="striped"
    size="lg"
>
    <template #default="{ item }">
        <div class="p-4">{{ item.name }}</div>
    </template>
</VirtualScroll>
```

### 加载更多

```vue
<VirtualScroll
    :items="items"
    @scroll-end="loadMore"
>
    <template #default="{ item }">
        <div class="p-4">{{ item.name }}</div>
    </template>
    <template #loading>
        <div class="p-4 text-center">加载中...</div>
    </template>
</VirtualScroll>
```

### 空状态

```vue
<VirtualScroll :items="[]">
    <template #empty>
        <div class="p-8 text-center">
            <Icon name="empty" class="w-16 h-16 mx-auto mb-4" />
            <p>暂无数据</p>
        </div>
    </template>
</VirtualScroll>
```

### 带边框的列表

```vue
<VirtualScroll
    :items="items"
    variant="bordered"
    :item-height="64"
>
    <template #default="{ item }">
        <div class="flex items-center gap-4 p-4">
            <Avatar :src="item.avatar" />
            <div>
                <p class="font-bold">{{ item.name }}</p>
                <p class="text-sm text-muted">{{ item.email }}</p>
            </div>
        </div>
    </template>
</VirtualScroll>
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
<script setup>
import { ref } from 'vue'
import { VirtualScroll } from 'brutx-ui-vue'

const listRef = ref(null)
const items = Array.from({ length: 10000 }, (_, i) => ({ id: i, name: `项目 ${i + 1}` }))

function jumpToMiddle() {
    listRef.value?.scrollToIndex(Math.floor(items.length / 2))
}
</script>

<template>
    <Button @click="jumpToMiddle">跳转到中间</Button>
    <VirtualScroll ref="listRef" :items="items" :item-height="48">
        <template #default="{ item }">
            <div class="p-4">{{ item.name }}</div>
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
- **键盘操作**：支持 `aria-label` 国际化标签

## 常见问题

**Q: 列表项高度不固定时，虚拟滚动会出现跳动怎么办？**

A: `itemHeight` 是预估值，用于计算滚动位置。如果列表项高度差异较大，可能导致滚动时出现跳动。建议将 `itemHeight` 设置为大多数列表项的平均高度，或者通过 CSS 确保所有列表项高度一致。适当增大 `overscan` 值也可以缓解跳动感。

**Q: 安装后组件显示提示信息而非正常渲染，是什么原因？**

A: `VirtualScroll` 依赖 `@tanstack/vue-virtual`，属于可选依赖。如果未安装该包，组件会显示安装提示而非报错。请执行 `pnpm add @tanstack/vue-virtual` 安装依赖后重新启动项目。

**Q: 滚动到底部时 `scroll-end` 事件没有触发？**

A: 容器需要有可滚动的纵向内容。`scrollEndThreshold` 为正值时，向下滚动到剩余距离小于该值即发出事件。设为 `0` 时，滚动到达底部才发出。离开底部范围后，再次进入可重新触发。
