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
<script setup lang="ts">
import { ref } from 'vue'
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'

const date = ref<ComponentProps<typeof Calendar>['modelValue']>(null)
</script>

<template>
    <Calendar v-model="date" />
</template>
```

### 日期范围选择

```vue
<script setup lang="ts">
import { ref } from 'vue'
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'

const dateRange = ref<ComponentProps<typeof Calendar>['modelValue']>(null)
</script>

<template>
    <Calendar v-model="dateRange" :is-range="true" />
</template>
```

### 禁用状态

`disabled` 会停用翻月和日期选择。卡片模式保留可读的日程标题，窄屏仍可横向滚动。启用后会恢复自定义日程渲染器。

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'
</script>

<template>
    <Calendar disabled />
</template>
```

### 语言

日历默认读取 `provideLocale` 注入语言包的 `code`；语言包未提供代码时使用 `zh-CN`。可通过 `locale` 为单个日历指定 v-calendar 支持的语言代码：

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'
</script>

<template>
    <Calendar locale="en-US" />
</template>
```

`locale` 控制日期格式与月份标题。中文和英文内置翻月按钮名称。使用其他语言时，通过 `provideLocale` 提供同一语言的 `calendar.previousMonth`、`calendar.nextMonth`、`datePicker.previousYear` 和 `datePicker.nextYear`，让读屏时的按钮名称与标题一致。

## API 参考

<span id="事件"></span>

<ComponentApi name="calendar" />

<span id="插槽"></span>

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

const today = new Date()
const events = [
    { date: today, title: '团队会议' },
    { date: today, title: '产品发布' },
    { date: today, title: '代码审查' },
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

const today = new Date()
const events = [
    { date: today, title: '团队会议' },
    { date: today, title: '产品发布' },
    { date: today, title: '代码审查' },
]
</script>

<template>
    <Calendar :events="events" mode="card" />
</template>
```

### 自定义事件渲染

卡片模式下，`eventRenderer` 控制每条日程的显示内容。自定义样式时请保留日程标题。

```vue
<script setup lang="ts">
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'
import { h } from 'vue'

const today = new Date()
const events = [
    { date: today, title: '团队会议' },
    { date: today, title: '产品发布' },
]

const renderEvent: NonNullable<ComponentProps<typeof Calendar>['eventRenderer']> = (event) => {
    return h('strong', { class: 'wrap-anywhere' }, event.title)
}
</script>

<template>
    <Calendar mode="card" :events="events" :event-renderer="renderEvent" />
</template>
```

## 可访问性

- 用 `Tab` 访问翻月按钮、月份标题和当前日期。用方向键移动日期焦点，按 `Enter` 或空格键选择。
- 打开月份标题即可选择月份，点击网格上方的年份可切换年份。用方向键在网格中移动，按 `Escape` 返回月份标题并保留原来的日期。
- 日期按钮提供完整日期和选中状态，今天带下划线。触屏上需要常驻展示日程标题时，可使用卡片模式。
