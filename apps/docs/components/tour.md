---
title: Tour 导览
description: 分步引导组件，通过 Canvas 挖孔遮罩和弹出面板逐步引导用户了解界面功能。
---

# Tour 导览

新粗野主义风格的分步引导组件。使用 Canvas 局部挖孔遮罩高亮目标元素，配合弹出面板展示步骤说明，支持四方向定位、键盘导航和视口边界约束，帮助用户快速了解界面功能。

## 预览

<ComponentPreview>
  <TourDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="tour" />

## 用法

### 基础用法

定义步骤数组，通过 `v-model:open` 和 `v-model:current` 控制导览的显示状态和当前步骤：

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    {
        target: '#step-nav',
        title: '导航栏',
        description: '这里是主导航区域，包含应用的主要入口链接。',
        placement: 'bottom',
    },
    {
        target: '#step-search',
        title: '搜索功能',
        description: '使用搜索框快速查找你需要的内容。',
        placement: 'right',
    },
    {
        target: '#step-profile',
        title: '个人中心',
        description: '点击头像可以进入个人中心管理你的资料。',
        placement: 'left',
    },
]
</script>

<template>
    <Tour v-model:open="isOpen" v-model:current="current" :steps="steps" />
</template>
```

### 自定义 placement 和 mask

每个步骤可以独立设置弹出方向（`placement`）和是否显示遮罩（`mask`）。当步骤未指定时，继承组件级别的 `mask` 属性（默认 `true`）。

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    {
        target: '#hero-section',
        title: '欢迎',
        description: '这是首屏展示区域。',
        placement: 'top',
        mask: true,
    },
    {
        target: '#sidebar',
        title: '侧边栏',
        description: '侧边栏不显示遮罩。',
        placement: 'right',
        mask: false,
    },
]
</script>

<template>
    <Tour v-model:open="isOpen" v-model:current="current" :steps="steps" />
</template>
```

### 监听事件

通过 `@skip`、`@finish` 和 `@close` 事件响应用户操作：

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    { target: '#feature-a', title: '功能 A', description: '了解功能 A 的用途。' },
    { target: '#feature-b', title: '功能 B', description: '了解功能 B 的用途。' },
]

const onSkip = () => {
    console.log('用户跳过了导览')
}

const onFinish = () => {
    console.log('用户完成了所有步骤')
}

const onClose = () => {
    console.log('导览已关闭')
}
</script>

<template>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="onSkip"
        @finish="onFinish"
        @close="onClose"
    />
</template>
```

### 自定义滚动行为

通过 `scrollIntoViewOptions` 自定义目标元素滚动到视口时的行为：

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    { target: '#section-1', title: '第一部分', description: '页面顶部的内容。' },
    { target: '#section-2', title: '第二部分', description: '需要向下滚动才能看到。' },
]
</script>

<template>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        :scroll-into-view-options="{ behavior: 'smooth', block: 'center' }"
    />
</template>
```

## 数据类型

### TourStep

```ts
interface TourStep {
    target: string | HTMLElement
    title?: string
    description?: string
    placement?: 'top' | 'bottom' | 'left' | 'right'
    mask?: boolean
}
```

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `target` | `string \| HTMLElement` | — | 目标元素，CSS 选择器字符串或 DOM 元素引用（必需） |
| `title` | `string` | — | 步骤标题 |
| `description` | `string` | — | 步骤描述文本 |
| `placement` | `'top' \| 'bottom' \| 'left' \| 'right'` | `'bottom'` | 弹出面板相对目标元素的显示方向 |
| `mask` | `boolean` | — | 是否为此步骤显示遮罩，未指定时继承组件级 `mask` 属性 |

## 导出类型

```ts
import type { TourStep, TourProps } from 'brutx-ui-vue'
```

## API 参考

<span id="tourstep-1"></span>
<span id="tour"></span>
<span id="事件"></span>

<ComponentApi name="tour" />

## 可访问性

- **键盘操作**：从导览面板按 `Escape` 跳过导览。按钮及目标控件保留原生按键行为。
- 面板以当前步骤标题作为可访问名称。说明超出可用高度时，可按 `Tab` 或 `Shift+Tab` 聚焦说明区，再用方向键、`Home` 或 `End` 滚动阅读。切换步骤后从新说明的开头显示。
- **焦点管理**随遮罩设置变化。有遮罩时，`Tab` 和 `Shift+Tab` 在导览面板与高亮目标之间循环。若高亮目标打开了对话框或下拉菜单，键盘先操作该浮层。其他页面区域暂停交互。无遮罩步骤保留页面的键盘操作。关闭导览时，在原控件仍可用且焦点未移往其他操作的情况下还原焦点。
- 面板优先使用能完整展示内容的方向。空间紧张时会为操作按钮保留空间，限制说明区高度，或移到高亮目标侧边。

## 常见问题

**Q: 目标元素不在可视区域内怎么办？**

切换步骤时，Tour 会调用 `scrollIntoView`。默认将目标居中，居中后空间不足时会尝试把目标对齐到视口底部，给上方的面板留出空间。要始终居中，可设置 `:scroll-into-view-options="{ block: 'center', inline: 'nearest' }"`。

**Q: 目标元素大小发生变化后遮罩位置不对？**

A: Tour 内部使用 `ResizeObserver` 监听目标元素的尺寸变化，自动重新计算遮罩挖孔区域和弹出面板位置。同时注册了全局 `scroll` 和 `resize` 事件监听器，防止页面滚动或窗口缩放导致定位漂移。所有监听器在组件卸载时自动注销。

**Q: 如何使用 DOM 元素引用代替 CSS 选择器？**

A: 从模板引用（`ref`）中读取 `HTMLElement`，并在元素可用后渲染导览。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Tour, type TourStep } from 'brutx-ui-vue'

const targetEl = ref<HTMLElement | null>(null)
const isOpen = ref(true)
const current = ref(0)
const steps = computed<TourStep[]>(() => {
    const target = targetEl.value
    return target ? [{ target, title: '标题', description: '描述' }] : []
})
</script>

<template>
    <div ref="targetEl">目标元素</div>
    <Tour v-if="steps.length" v-model:open="isOpen" v-model:current="current" :steps="steps" />
</template>
```

**Q: 如何在最后一步之后自动执行某些逻辑？**

A: 监听 `@finish` 事件即可。该事件在用户完成所有步骤并点击"结束"按钮时触发。同时 `@close` 事件也会在跳过和完成两种情况下触发，适合统一处理导览关闭后的清理逻辑。
