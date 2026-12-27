---
title: Timeline 时间线
description: 时间线组件，用于垂直或水平展示一系列时间事件、里程碑或活动日志。
---

# Timeline 时间线

时间线按先后顺序展示事件。将时间和说明放在 `TimelineContent` 中，用 `TimelineDot` 区分节点，用 `TimelineConnector` 连接相邻节点。

## 预览

<ComponentPreview>
  <TimelineDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="timeline" />

## 用法

```vue
<script setup lang="ts">
import {
    Timeline, TimelineItem, TimelineSeparator,
    TimelineDot, TimelineConnector, TimelineContent,
} from 'brutx-ui-vue'
</script>

<template>
    <Timeline aria-label="海报印刷">
        <TimelineItem>
            <TimelineSeparator>
                <TimelineDot shape="square">1</TimelineDot>
                <TimelineConnector />
            </TimelineSeparator>
            <TimelineContent>
                <time datetime="09:50">09:50</time>
                <p>校样通过</p>
            </TimelineContent>
        </TimelineItem>
        <TimelineItem aria-current="step">
            <TimelineSeparator>
                <TimelineDot variant="success" led>2</TimelineDot>
            </TimelineSeparator>
            <TimelineContent>
                <time datetime="10:00">10:00</time>
                <p>正在印刷</p>
            </TimelineContent>
        </TimelineItem>
    </Timeline>
</template>
```

### 水平时间线

将 `orientation` 设为 `horizontal`。内容超出可用宽度时，用户可以横向滑动，或用 Tab 进入列表后按左右方向键滚动。

```vue
<script setup lang="ts">
import {
    Timeline, TimelineItem, TimelineSeparator,
    TimelineDot, TimelineConnector, TimelineContent,
} from 'brutx-ui-vue'

const events = [
    { at: '09:00', title: '收到原稿', variant: 'default' },
    { at: '09:15', title: '调好油墨', variant: 'secondary' },
    { at: '09:30', title: '首张套色偏移', variant: 'danger' },
    { at: '09:40', title: '重新对齐网版', variant: 'primary' },
    { at: '09:50', title: '校样通过', variant: 'success' },
] as const
</script>

<template>
    <Timeline orientation="horizontal" aria-label="印刷进度">
        <TimelineItem v-for="(event, index) in events" :key="event.at">
            <TimelineSeparator>
                <TimelineDot :variant="event.variant" shape="diamond">{{ index + 1 }}</TimelineDot>
                <TimelineConnector v-if="event !== events.at(-1)" />
            </TimelineSeparator>
            <TimelineContent class="text-center">
                <time :datetime="event.at">{{ event.at }}</time>
                <p>{{ event.title }}</p>
            </TimelineContent>
        </TimelineItem>
    </Timeline>
</template>
```

### 交替布局

`alternate` 让垂直时间线在宽栏中交替排列，窄栏自动切换为单列。容器宽度决定排版，节点的阅读顺序保持不变。

```vue
<script setup lang="ts">
import {
    Timeline, TimelineItem, TimelineSeparator,
    TimelineDot, TimelineConnector, TimelineContent,
} from 'brutx-ui-vue'

const events = [
    { at: '09:00', title: '收到原稿', variant: 'default' },
    { at: '09:15', title: '调好油墨', variant: 'secondary' },
    { at: '09:30', title: '首张套色偏移', variant: 'danger' },
    { at: '09:40', title: '重新对齐网版', variant: 'primary' },
    { at: '09:50', title: '校样通过', variant: 'success' },
] as const
</script>

<template>
    <Timeline alternate aria-label="印刷进度">
        <TimelineItem v-for="(event, index) in events" :key="event.at">
            <TimelineSeparator>
                <TimelineDot :variant="event.variant" shape="circle">{{ index + 1 }}</TimelineDot>
                <TimelineConnector v-if="event !== events.at(-1)" />
            </TimelineSeparator>
            <TimelineContent>
                <time :datetime="event.at">{{ event.at }}</time>
                <p>{{ event.title }}</p>
            </TimelineContent>
        </TimelineItem>
    </Timeline>
</template>
```

::: tip 说明

直接子项从 0 开始自动编号。若某项设置 `:index="5"`，下一项从 6 继续。水平布局按顺序排成一行。

:::

## 变体

`shape` 控制标记轮廓，`variant` 控制配色。可以用 `led` 标注当前节点，系统开启减少动态效果时标记保持静止。

### 形状 (`shape`)

| 形状 | 说明 |
|------|------|
| `circle` | 经典的圆形小徽章 |
| `square` | 方正的硬朗线条卡片 |
| `diamond` | 斜向 45 度旋转的菱形（文字插槽内容会被内部自动反向微调，以防排版发生倾斜） |

### 配色 (`variant`)

| 变体 | 说明 |
|------|------|
| `default` | 背景色 |
| `primary` | 主色 |
| `secondary` | 辅助色 |
| `accent` | 强调色 |
| `success` | 成功色 |
| `danger` | 危险色 |

## 子组件

| 组件 | 说明 |
|------|------|
| `Timeline` | 根容器，管理布局方向和交替排列 |
| `TimelineItem` | 单个时间节点 |
| `TimelineSeparator` | 节点分隔区域，包含 Dot 和 Connector |
| `TimelineDot` | 节点徽标，支持形状和配色变体 |
| `TimelineConnector` | 节点之间的连接线 |
| `TimelineContent` | 节点内容区域 |

## API 参考

<span id="timeline"></span>
<span id="timelineitem"></span>
<span id="timelineseparator"></span>
<span id="timelinedot"></span>
<span id="timelineconnector"></span>
<span id="timelinecontent"></span>
<span id="插槽"></span>
<span id="timeline-1"></span>
<span id="timelineitem-1"></span>
<span id="timelineseparator-1"></span>
<span id="timelinedot-1"></span>
<span id="timelineconnector-1"></span>
<span id="timelinecontent-1"></span>

<ComponentApi name="timeline" />

## 可访问性

- 根元素和节点分别提供 `list` 与 `listitem` 语义。用 `aria-label` 命名时间线，或用 `aria-labelledby` 引用可见标题。
- 标记和连线仅作装饰。用正文写明状态，时间使用 `<time datetime="…">`，当前步骤可在 `TimelineItem` 上设置 `aria-current="step"`。
- 将链接和按钮放在 `TimelineContent` 内。列表重排时，为每个事件指定稳定的 `key`，让焦点跟随原控件。
