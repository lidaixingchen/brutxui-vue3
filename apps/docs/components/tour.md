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

点击“开始导览”后，依次查看项目、进度和状态。每次重新打开都会回到第一步。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const id = useId()
const areas = [
    { title: '项目', value: '工作台', description: '在这里查看当前项目。' },
    { title: '进度', value: '72%', description: '这里显示已完成的工作比例。' },
    { title: '状态', value: '待审核', description: '提交后在这里跟踪审核状态。' },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        开始导览
    </Button>
    <div class="flex flex-wrap gap-3">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-w-0 basis-32 grow border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = '已跳过导览'"
        @finish="result = '已完成导览'"
    />
</template>
```

### 自定义 placement 和 mask

每个步骤可以独立设置弹出方向（`placement`）和是否显示遮罩（`mask`）。当步骤未指定时，继承组件级别的 `mask` 属性（默认 `true`）。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const id = useId()
const areas = [
    { title: '团队', value: '设计组', description: '先聚焦当前团队。', placement: 'top', mask: true },
    { title: '权限', value: '可编辑', description: '这一步可以同时操作页面。', placement: 'right', mask: false },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        开始导览
    </Button>
    <div class="flex flex-wrap gap-3">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-w-0 basis-32 grow border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = '已跳过导览'"
        @finish="result = '已完成导览'"
    />
</template>
```

### 监听事件

`@skip` 和 `@finish` 记录退出方式，`@close` 在两种情况下都会触发。关闭后，卡片下方显示本次结果。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const closed = ref(false)
const id = useId()
const areas = [
    { title: '草稿', value: '已保存', description: '选择跳过可以提前退出。' },
    { title: '发布', value: '待确认', description: '选择结束后查看结果。' },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    closed.value = false
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        开始导览
    </Button>
    <div class="flex flex-wrap gap-3">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-w-0 basis-32 grow border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ closed ? result : '' }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = '已跳过导览'"
        @finish="result = '已完成导览'"
        @close="closed = true"
    />
</template>
```

### 自定义滚动行为

切到第二步时，列表会滚动到“通知方式”。这里通过 `scrollIntoViewOptions` 让当前目标尽量居中。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const id = useId()
const areas = [
    { title: '收件人', value: '设计组', description: '先查看接收对象。' },
    { title: '通知方式', value: '站内提醒', description: '切换步骤时自动滚动到这里。' },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        开始导览
    </Button>
    <div class="max-h-44 space-y-8 overflow-y-auto">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-h-36 border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        :scroll-into-view-options="{ block: 'center', inline: 'nearest' }"
        @skip="result = '已跳过导览'"
        @finish="result = '已完成导览'"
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
| `title` | `string` | 功能导览 | 步骤标题，留空时使用当前语言的默认值 |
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

- 步骤切换时，状态区域会更新标题、当前步数和总步数。按住 `Enter` 只执行一次面板操作，松开后可继续。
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
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const target = ref<HTMLElement | null>(null)
const steps = computed<TourStep[]>(() => target.value
    ? [{ target: target.value, title: '存储空间', description: '查看可用容量。' }]
    : [])

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        开始导览
    </Button>
    <article ref="target" class="border-3 border-brutal p-3 font-bold">
        可用存储空间 · 2 GB
    </article>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-if="steps.length"
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = '已跳过导览'"
        @finish="result = '已完成导览'"
    />
</template>
```

**Q: 如何在最后一步之后自动执行某些逻辑？**

A: 监听 `@finish` 事件即可。该事件在用户完成所有步骤并点击"结束"按钮时触发。同时 `@close` 事件也会在跳过和完成两种情况下触发，适合统一处理导览关闭后的清理逻辑。
