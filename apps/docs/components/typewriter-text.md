---
title: TypewriterText 打字机文本
description: 逐字符显示的打字机动画效果组件，支持循环播放、光标闪烁和无障碍支持。
---

# TypewriterText 打字机文本

逐字显示一段文字，保留完整句子的排版空间。选择打字速度，暂停在当前字符，或在播放结束后重播。

## 预览

<ComponentPreview>
    <TypewriterTextDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="typewriter-text" />

## 用法

```vue
<script setup lang="ts">
import { TypewriterText } from 'brutx-ui-vue'
</script>

<template>
    <TypewriterText text="趁油墨未干，写一张明信片。" :speed="90" weight="bold" />
</template>
```

### 循环播放

通过 `paused` 暂停打字和光标。`delay` 以毫秒为单位，同时设置首轮等待和两轮之间的停留时间。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, TypewriterText } from 'brutx-ui-vue'

const paused = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <TypewriterText text="下一站，印刷市集。" :speed="100" :delay="800" :paused="paused" loop />
        <Button class="justify-self-start motion-reduce:hidden" @click="paused = !paused">
            {{ paused ? '继续' : '暂停' }}
        </Button>
    </div>
</template>
```

### 事件监听

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { TypewriterText } from 'brutx-ui-vue'

const finished = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-2">
        <TypewriterText
            text="欢迎来到独立出版工作室。"
            :speed="80" @start="finished = false" @complete="finished = true"
        />
        <p class="text-sm font-bold">{{ finished ? '已完成' : '排字中' }}</p>
    </div>
</template>
```

## 变体

| 变体 | CSS 类 |
|------|--------|
| `normal` | `font-normal` |
| `medium` | `font-medium` |
| `bold` | `font-bold` |
| `black` | `font-black` |

## 尺寸

`size` 支持 `sm`、`default`、`lg`、`xl` 和 `2xl`。光标随文字大小和颜色变化，设置 `:cursor="false"` 可隐藏光标。

```vue
<script setup lang="ts">
import { TypewriterText } from 'brutx-ui-vue'
</script>

<template>
    <TypewriterText text="今日短笺" size="2xl" weight="black" :speed="140" :cursor="false" />
</template>
```

## API 参考

<span id="事件"></span>

<ComponentApi name="typewriter-text" />

## 可访问性

- 服务端输出完整文案。辅助技术读取完整句子，逐字变化和光标只用于视觉呈现。
- 系统偏好减少动态效果时，立即显示全文，跳过等待和循环。可以用 `motion-reduce:hidden` 隐藏播放控制。
- 内容滚出视口、切换至后台或页面进入缓存时暂停计时，恢复显示后接续播放。

## 常见问题

**更新文字时会发生什么？**

新文案从首字重新播放。清空文本会结束计时。组合表情、旗帜和重音字符按完整字素显示。

**何时触发事件？**

每轮首字出现时触发 `start`，全文显示时触发 `complete`。循环模式下每轮完成后至少停留一个字符间隔。关闭循环会取消下一轮。
