---
title: Calendar 日历
description: 日历组件，支持日期选择与范围选择，结合新粗野主义边框与硬质阴影设计。
---

# Calendar 日历

新粗野主义风格的日历组件，基于 v-calendar DatePicker 构建，支持单日期和日期范围选择。提供粗边框 + 硬质阴影的标志性 brutal 风格，以及选中态、范围态、今天高亮等视觉反馈。

## 预览

<ComponentPreview>
  <CalendarDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="calendar" />

**需要额外安装依赖：**

```bash
pnpm add v-calendar
```

## 用法

### 单日期选择

```vue
<script setup>
import { ref } from 'vue'
import { Calendar } from 'brutx-ui-vue/calendar'

const date = ref(null)
</script>

<template>
    <Calendar v-model="date" />
</template>
```

### 日期范围选择

```vue
<script setup>
import { ref } from 'vue'
import { Calendar } from 'brutx-ui-vue/calendar'

const dateRange = ref(null)
</script>

<template>
    <Calendar v-model="dateRange" :is-range="true" />
</template>
```

### 禁用状态

`disabled` 会停用翻月和日期选择。卡片模式保留可读的日程标题，窄屏仍可横向滚动。启用后会恢复自定义日程渲染器。

```vue
<template>
    <Calendar :disabled="true" />
</template>
```

### 语言

日历默认读取 `provideLocale` 注入语言包的 `code`；语言包未提供代码时使用 `zh-CN`。可通过 `locale` 为单个日历指定 v-calendar 支持的语言代码：

```vue
<Calendar locale="en-US" />
```

`locale` 控制日期格式与月份标题。中文和英文内置翻月按钮名称。使用其他语言时，通过 `provideLocale` 提供同一语言的 `calendar.previousMonth` 和 `calendar.nextMonth`，让读屏时的按钮名称与标题一致。

## API 参考

<span id="事件"></span>

<ComponentApi name="calendar" />

## 插槽

以下插槽由底层 v-calendar DatePicker 支持，并经 Calendar 透传，可用于自定义头部和日期单元格：

| 插槽 | 作用域 | 说明 |
|------|--------|------|
| `header-prev-button` | — | 自定义上一月导航按钮（默认显示 ChevronLeft 图标） |
| `header-title` | `{ title: string }` | 自定义头部标题（默认加粗大写显示） |
| `header-next-button` | — | 自定义下一月导航按钮（默认显示 ChevronRight 图标） |
| `day-content` | `{ day: object, dayProps: object, dayEvents: object }` | 自定义日期单元格内容 |

## 事件标记

通过 `events` 属性在日历上标记事件，支持两种显示模式。

### 数据类型

```ts
interface CalendarEvent {
    date: Date | string    // 事件日期
    title: string          // 事件标题
    [key: string]: unknown // 其他自定义字段
}
```

事件日期如果传入 `YYYY-MM-DD` 字符串，会按本地日期解析为当天，不经过原生 `Date` 对纯日期字符串的 UTC/时区推断。完整 datetime 字符串仍按浏览器原生 `Date` / ISO datetime 语义解析；需要跨时区一致性时，推荐直接传入 `Date` 对象或带时区偏移的完整 ISO 字符串。

### default 模式

圆点指示器 + Tooltip，适合事件较少的场景：

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'

const events = [
    { date: '2025-07-15', title: '团队会议' },
    { date: '2025-07-20', title: '产品发布' },
    { date: '2025-07-20', title: '代码审查' },
]
</script>

<template>
    <Calendar :events="events" />
</template>
```

### card 模式

自适应高度卡片 + 胶囊徽章，适合事件较多的场景：

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'

const events = [
    { date: '2025-07-15', title: '团队会议' },
    { date: '2025-07-20', title: '产品发布' },
    { date: '2025-07-20', title: '代码审查' },
]
</script>

<template>
    <Calendar :events="events" mode="card" />
</template>
```

### 自定义事件渲染

通过 `eventRenderer` 自定义事件的渲染内容：

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'
import { h } from 'vue'

const events = [
    { date: '2025-07-15', title: '团队会议', color: 'red' },
    { date: '2025-07-20', title: '产品发布', color: 'blue' },
]

function renderEvent(event) {
    return h('span', { style: { color: event.color } }, event.title)
}
</script>

<template>
    <Calendar :events="events" :event-renderer="renderEvent" />
</template>
```

## 可访问性

- **键盘操作**：通过 v-calendar 内置支持，可使用方向键在日期间导航，`Enter` / `Space` 选择日期，`Escape` 关闭弹出面板（如有）
- **ARIA 属性**：v-calendar 自动为日期网格管理 `role="grid"`、`role="gridcell"` 等语义化属性
- **焦点管理**：导航按钮可通过 `Tab` 键聚焦，日期单元格支持方向键导航
