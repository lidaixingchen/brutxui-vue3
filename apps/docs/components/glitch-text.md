---
title: GlitchText 故障撕裂文本
description: 给标题添加彩色重影，按点击、悬停、定时或手动触发，并支持减少动态效果。
---

# GlitchText 故障撕裂文本

点按预览中的标题来切换彩色重影，再改写标题、调节方向和速度。文字和点击范围在播放时保持原位。

## 预览

<ComponentPreview>
  <GlitchTextDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="glitch-text" />

## 用法

```vue
<script setup lang="ts">
import { GlitchText } from 'brutx-ui-vue'
</script>

<template>
    <GlitchText text="信号中断" trigger="click" class="text-3xl" />
</template>
```

## 变体

### 触发模式

| 模式 | 操作 |
| --- | --- |
| `hover` | 鼠标移入时播放，移出时停止。默认模式，适合装饰文字。 |
| `click` | 点击、轻触、回车或空格切换效果。 |
| `autoplay` | 按 `interval` 周期播放，鼠标移入暂停。请提供停止控制，切换到 `none` 可结束定时播放。 |
| `none` | 通过组件引用调用 `play()` 和 `stop()`。 |

### 速度变体

| 速度 | CSS 变量值 |
| ---- | --------- |
| `slow` | `--glitch-duration: 800ms` |
| `medium` | `--glitch-duration: 300ms`（默认） |
| `fast` | `--glitch-duration: 100ms` |

### 撕裂方向

`horizontal` 沿水平方向错开颜色，`vertical` 沿垂直方向错开，`both` 同时偏移两个方向。

```vue
<script setup lang="ts">
import { GlitchText } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <GlitchText text="水平" direction="horizontal" trigger="click" />
        <GlitchText text="垂直" direction="vertical" trigger="click" />
        <GlitchText text="双向" direction="both" trigger="click" />
    </div>
</template>
```


## 程序化控制

将触发模式设为 `none`，让外部按钮负责播放和停止。传入插槽时，组件读取渲染后的文字。另传非空 `text` 可单独指定重影内容。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, GlitchText } from 'brutx-ui-vue'

const title = ref<InstanceType<typeof GlitchText>>()
</script>

<template>
    <div class="grid min-w-0 gap-4">
        <GlitchText ref="title" trigger="none" class="text-2xl">正在接收</GlitchText>
        <div class="flex flex-wrap gap-3">
            <Button @click="title?.play()">播放</Button>
            <Button variant="outline" @click="title?.stop()">停止</Button>
        </div>
    </div>
</template>
```

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="glitch-text" />

## 可访问性

- `trigger="click"` 提供按钮语义、焦点和 `aria-pressed`。请将链接和按钮放在它外面。键盘激活也会触发一次原生点击。
- 系统要求减少动态效果或启用强制配色时，隐藏彩色重影。点击模式仍用下划线和选中样式反馈状态。
