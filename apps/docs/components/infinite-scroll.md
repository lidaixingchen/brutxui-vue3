---
title: InfiniteScroll 无限滚动
description: 滚动到底部自动加载更多数据。
---

# InfiniteScroll 无限滚动

滚动到底部自动加载更多数据。使用 `IntersectionObserver` 实现高效的滚动检测。

## 预览

<ComponentPreview>
  <InfiniteScrollDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="infinite-scroll" />

## 用法

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { Button, InfiniteScroll } from 'brutx-ui-vue'

const INITIAL_ITEMS = 20
const PAGE_SIZE = 10
const TOTAL_ITEMS = 50
const scrollRef = ref<{ resetLoading: () => void } | null>(null)
const items = ref(Array.from({ length: INITIAL_ITEMS }, (_, index) => `项目 ${index + 1}`))
const hasMore = ref(true)
const loadFailed = ref(false)

// 在实际应用中，用分页 API 替换此函数。
async function fetchPage(offset: number) {
    const length = Math.min(PAGE_SIZE, TOTAL_ITEMS - offset)
    return {
        items: Array.from({ length }, (_, index) => `项目 ${offset + index + 1}`),
        hasMore: offset + length < TOTAL_ITEMS,
    }
}

async function loadMore() {
    try {
        const page = await fetchPage(items.value.length)
        items.value.push(...page.items)
        hasMore.value = page.hasMore
    } catch {
        loadFailed.value = true
    } finally {
        await nextTick()
        scrollRef.value?.resetLoading()
    }
}
</script>

<template>
    <InfiniteScroll
        ref="scrollRef"
        :disabled="!hasMore || loadFailed"
        @load="loadMore"
    >
        <div v-for="item in items" :key="item" class="p-4 border-b">
            {{ item }}
        </div>
    </InfiniteScroll>
    <div v-if="loadFailed">
        加载失败。 <Button @click="loadFailed = false">重试</Button>
    </div>
    <p v-else-if="!hasMore">已加载全部项目。</p>
</template>
```

追加数据后，先用 `nextTick()` 等待列表和 `disabled` 生效，再调用 `resetLoading()` 结束本次加载。失败时暂停自动加载，点击重试后重新启用；数据耗尽后保持禁用。

### 自定义加载状态

在加载插槽中同时显示图标和文字。示例模拟一次短请求，等新内容渲染完成后释放加载状态。

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { InfiniteScroll, Spinner } from 'brutx-ui-vue'

const PAGE_SIZE = 20
const TOTAL_ITEMS = 60
const count = ref(PAGE_SIZE)
const scrollRef = ref<{ resetLoading: () => void } | null>(null)
const PREVIEW_DELAY_MS = 600

async function loadMore() {
    await new Promise(resolve => setTimeout(resolve, PREVIEW_DELAY_MS))
    count.value = Math.min(count.value + PAGE_SIZE, TOTAL_ITEMS)
    await nextTick()
    scrollRef.value?.resetLoading()
}
</script>

<template>
    <InfiniteScroll ref="scrollRef" :disabled="count >= TOTAL_ITEMS" @load="loadMore">
        <p v-for="index in count" :key="index" class="p-4">项目 {{ index }}</p>
        <template #loading>
            <div class="flex items-center justify-center gap-2 py-4">
                <Spinner size="sm" />
                <span>加载中…</span>
            </div>
        </template>
    </InfiniteScroll>
    <p role="status">已显示 {{ count }} / {{ TOTAL_ITEMS }}</p>
</template>
```

### 禁用状态

上面的分页示例通过 `:disabled="!hasMore || loadFailed"` 暂停加载。每页返回后，用接口的 `hasMore` 更新分页状态，再等待视图更新并调用 `resetLoading()`。还有数据时，滚动到底部可继续加载下一页。加载失败后点击「重试」恢复分页，数据耗尽后停止请求。

## API 参考

<span id="事件"></span>
<span id="插槽"></span>
<span id="暴露的方法"></span>

<ComponentApi name="infinite-scroll" />

## 组合式函数

将目标引用绑定到最后一行之后的占位元素。设置 `immediate: false` 后，等占位元素接近视口时再加载下一页。

传入的目标 Ref 可以动态更新。组合式函数跟随当前元素，目标变为 `null` 时暂停观察。切换目标会取消由旧目标排队的加载，已开始的加载继续执行。如果旧目标的加载失败，组合式函数会重新检查当前目标的相交状态。

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useInfiniteScroll } from 'brutx-ui-vue/infinite-scroll'

const PAGE_SIZE = 20
const TOTAL_ITEMS = 60
const count = ref(PAGE_SIZE)
const sentinel = ref<HTMLElement | null>(null)

const { isLoading, resetLoading } = useInfiniteScroll(sentinel, {
    immediate: false,
    get disabled() {
        return count.value >= TOTAL_ITEMS
    },
    async onLoad() {
        count.value = Math.min(count.value + PAGE_SIZE, TOTAL_ITEMS)
        await nextTick()
        resetLoading()
    },
})
</script>

<template>
    <div :aria-busy="isLoading">
        <p v-for="index in count" :key="index" class="p-4">项目 {{ index }}</p>
        <div ref="sentinel" class="h-px" aria-hidden="true" />
    </div>
    <p role="status">已显示 {{ count }} / {{ TOTAL_ITEMS }}</p>
</template>
```

`isLoading` 是只读状态。加载成功后调用 `resetLoading()` 释放当前加载并重新检查目标。需要暂停时设置 `disabled`，例如在传入的响应式选项对象中根据是否还有数据更新此值。

### useInfiniteScroll 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `distance` | `number` | `100` | 触发距离阈值（像素） |
| `delay` | `number` | `200` | 防抖延迟（毫秒） |
| `disabled` | `boolean` | `false` | 是否禁用 |
| `immediate` | `boolean` | `true` | 挂载时是否立即检查 |
| `onLoad` | `() => void \| Promise<void>` | —（必填） | 加载回调 |

### useInfiniteScroll 返回值

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `isLoading` | `Readonly<Ref<boolean>>` | 是否正在加载 |
| `resetLoading` | `() => void` | 重置加载状态并重新检查当前目标 |

## 可访问性

- **屏幕阅读器**：加载状态会被播报
- **减少动效**：加载动画尊重 `prefers-reduced-motion` 设置
