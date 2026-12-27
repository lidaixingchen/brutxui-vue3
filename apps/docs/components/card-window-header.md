---
title: CardWindowHeader 窗口标题栏
description: 复古操作系统窗口标题栏，三色状态指示灯 + 等宽大写标题 + ASCII 窗口控制符，为卡片赋予机械终端窗口质感。
---

# CardWindowHeader 窗口标题栏

用三色灯、等宽标题和右侧控制符组成窗口标题栏。静态面板可以只展示装饰，交互面板可按需开放折叠、展开或关闭操作。

## 预览

<ComponentPreview>
  <CardWindowHeaderDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="card-window-header" />

## 用法

### 基础用法（静态装饰）

默认的三色灯与右侧字符仅用于装饰。设置 `:show-controls="false"` 可以隐藏右侧字符。

```vue
<script setup lang="ts">
import { CardWindowHeader } from 'brutx-ui-vue/card-window-header'
</script>

<template>
    <div class="overflow-hidden rounded-brutal border-3 border-brutal shadow-brutal">
        <CardWindowHeader title="设备状态" />
        <p class="p-4">就绪 · 已装入再生纸</p>
    </div>
</template>
```

### 交互控制模式

`closable`、`minimizable`、`maximizable` 分别启用关闭、最小化、最大化按钮。通过 `@close`、`@minimize` 和 `@maximize` 更新内容或窗口状态。

单独使用 `interactive-lamps` 时，只有左侧三盏灯提供操作。启用右侧按钮后，只有对应的灯带图标并接受点击。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CardWindowHeader } from 'brutx-ui-vue/card-window-header'

const collapsed = ref(false)
</script>

<template>
    <div class="overflow-hidden rounded-brutal border-3 border-brutal shadow-brutal">
        <CardWindowHeader
            title="印刷队列"
            interactive-lamps
            :minimizable="!collapsed"
            :maximizable="collapsed"
            minimize-aria-label="折叠队列"
            maximize-aria-label="展开队列"
            @minimize="collapsed = true"
            @maximize="collapsed = false"
        />
        <p v-show="!collapsed" class="p-4">poster.pdf · 正在印刷</p>
    </div>
</template>
```

### 自定义操作区插槽

`actions` 插槽替换右侧操作区，左侧指示灯保留各自的行为。当插槽内容为空时，右侧恢复内置操作或装饰。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CardWindowHeader } from 'brutx-ui-vue/card-window-header'
import { Button } from 'brutx-ui-vue/button'

const warningsOnly = ref(false)
</script>

<template>
    <div class="overflow-hidden rounded-brutal border-3 border-brutal shadow-brutal">
        <CardWindowHeader title="检查结果">
            <template #actions>
                <Button type="button" size="sm" :pressed="warningsOnly" @click="warningsOnly = !warningsOnly">
                    只看警告
                </Button>
            </template>
        </CardWindowHeader>
        <ul class="space-y-2 p-4">
            <li v-show="!warningsOnly">通过 · 字体已嵌入</li>
            <li>警告 · 缺少裁切线</li>
        </ul>
    </div>
</template>
```

## API 参考

<span id="emits"></span>

<ComponentApi name="card-window-header" />

## 可访问性

- 装饰性字符和指示灯不参与键盘导航。可操作的灯带图标，和右侧按钮一样支持 Tab、Enter 和空格键。
- `close-aria-label`、`minimize-aria-label` 和 `maximize-aria-label` 同时命名对应的按钮和操作灯。
- 折叠和展开互换时，焦点留在原来的一组操作中。如果关闭整个窗口，请将焦点移到重新打开的入口或下一项任务。
