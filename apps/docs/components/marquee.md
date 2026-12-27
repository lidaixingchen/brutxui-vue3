---
title: Marquee 跑马灯
description: 无限水平循环滚动的跑马灯横幅组件，支持 CSS 减少动态效果偏好并保持 SSR 水合结构稳定。
---

# Marquee 跑马灯

把文字和图片排成循环横幅。选择滚动方向、配色和字号，试试悬停暂停或按钮控制。放入链接、输入框等控件时，内容自动静态换行。

## 预览

<ComponentPreview>
  <MarqueeDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="marquee" />

## 用法

`speed` 是单次循环的秒数。将暂停按钮放在轨道外，通过 `paused` 控制播放。指针停留在横幅上时，`pause-on-hover` 也会让轨道暂停。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Marquee } from 'brutx-ui-vue'

const paused = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Marquee :speed="20" :paused="paused" pause-on-hover fade>
            <span>周末印刷市集</span>
            <span>手工海报</span>
            <span>独立刊物</span>
        </Marquee>
        <Button class="justify-self-start motion-reduce:hidden" @click="paused = !paused">
            {{ paused ? '继续滚动' : '暂停滚动' }}
        </Button>
    </div>
</template>
```

## 变体

`variant` 提供 `default`、`primary`、`accent` 和 `muted` 四种配色。背景和文字使用当前主题的成对颜色。

```vue
<script setup lang="ts">
import { Marquee } from 'brutx-ui-vue'
</script>

<template>
    <Marquee variant="primary" direction="right" pause-on-hover>
        <span>开放工作室</span>
        <span>免费入场</span>
    </Marquee>
</template>
```

## 尺寸

通过 `size` 属性控制文字大小与内边距。

| 尺寸 | 说明 |
|------|------|
| `sm` | 小号文字，紧凑内边距 |
| `default` | 默认大小 |
| `lg` | 大号文字，宽松内边距 |

```vue
<script setup lang="ts">
import { Marquee } from 'brutx-ui-vue'
</script>

<template>
    <Marquee size="lg" variant="accent">
        <span>周末市集</span>
        <span>现场印刷</span>
    </Marquee>
</template>
```

## API 参考

<span id="marquee"></span>

<ComponentApi name="marquee" />

## 可访问性

- 系统开启减少动态效果时，文字和图片自动换行并完整显示。边缘渐隐和装饰轨道同时隐藏。
- 链接、表单控件、音视频、画布和自定义元素只在原轨道静态展示，保留焦点、标签和表单归属。要让横幅持续滚动，可将操作控件放在外面。
- 循环时，装饰轨道在挂载后填充，带有 `aria-hidden` 和 `inert`。元素 ID 和可访问内容只在原轨道中出现。

## 样式定制

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `--speed` | `20s` | 单次循环动画时长，由 `speed` 属性自动设置 |
