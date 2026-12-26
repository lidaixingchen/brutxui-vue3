---
title: Backtop 回到顶部
description: 页面或局部区域内滚动的快速回到顶部组件，内置节流优化与经典硬阴影黑粗线框外观。
---

# Backtop 回到顶部

快速回到滚动视口顶部的辅助按钮，拥有粗野主义的厚重斜角硬投影和高亮黄配色。支持监听全局 window 滚动或指定的局部 DOM 节点滚动，提供 `useThrottle` 节流防护，防止由于短时间频繁派发 scroll 事件产生的 CPU 开销。

## 预览

<ComponentPreview>
  <BacktopDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="backtop" />

## 用法

### 基础全局用法

在页面中直接引入 `<Backtop>`。当全局视口向下滚动高度超过 200 像素时，按钮会自动以过渡动效浮现。

```vue
<script setup lang="ts">
import { Backtop } from 'brutx-ui-vue'

const ROW_COUNT = 60
const VISIBILITY_HEIGHT = 200
</script>

<template>
    <p v-for="row in ROW_COUNT" :key="row" class="p-3">第 {{ row }} 项</p>
    <Backtop :visibility-height="VISIBILITY_HEIGHT" />
</template>
```

### 监听局部滚动容器

把滚动容器和返回按钮放在同一个相对定位的父容器中，按钮会固定在可见区域。`target` 接受选择器或元素引用。容器设置 `tabindex="0"` 后，激活按钮即可回到列表继续使用键盘。

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Backtop } from 'brutx-ui-vue'

const targetId = useId()
const ROW_COUNT = 20
const VISIBILITY_HEIGHT = 100
</script>

<template>
    <div class="relative">
        <div
            :id="targetId"
            role="region"
            aria-label="项目列表"
            tabindex="0"
            class="h-60 overflow-y-auto border-3 border-brutal"
        >
            <p v-for="row in ROW_COUNT" :key="row" class="p-3">第 {{ row }} 项</p>
        </div>
        <Backtop :target="'#' + targetId" :visibility-height="VISIBILITY_HEIGHT" />
    </div>
</template>
```

### 改变偏置位置与色彩变体

通过 `right` 和 `bottom` 定位偏移量，并通过 `variant` 修改配色主题。

```vue
<script setup lang="ts">
import { Backtop } from 'brutx-ui-vue'

const ROW_COUNT = 60
const VISIBILITY_HEIGHT = 150
const INSET = 80
</script>

<template>
    <p v-for="row in ROW_COUNT" :key="row" class="p-3">第 {{ row }} 项</p>
    <Backtop variant="accent" :right="INSET" :bottom="INSET" :visibility-height="VISIBILITY_HEIGHT" />
</template>
```

## API 参考

<span id="backtop"></span>
<span id="事件"></span>
<span id="backtop-1"></span>

<ComponentApi name="backtop" />

## 可访问性

- **键盘操作**：按钮支持 Tab 聚焦及 Enter、Space 激活。
- **ARIA 属性**：按钮使用 `backtop.backToTop` 本地化文案作为无障碍名称。
- 按钮默认使用浏览器的平滑滚动。开启系统的**减少动态效果**后，激活按钮会立即回到顶部。
