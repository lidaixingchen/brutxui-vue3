---
title: ScratchCard 刮刮卡
description: Canvas 覆盖层驱动的刮刮卡组件，支持自定义覆盖层、进度回调和键盘可访问。
---

# ScratchCard 刮刮卡

用手指或鼠标刮开涂层，达到设定比例后自动揭晓。也可以用键盘或按钮直接查看结果。

调整容器尺寸、通过 `v-show` 隐藏再显示，或更换涂层颜色时，已经刮开的区域会保留。

## 预览

<ComponentPreview>
  <ScratchCardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="scratch-card" />

## 用法

```vue
<script setup lang="ts">
import { ScratchCard } from 'brutx-ui-vue'
</script>

<template>
    <ScratchCard :percentage="35" class="w-full max-w-sm shadow-brutal">
        <div class="grid min-h-40 place-items-center bg-brutal-accent p-4 text-center font-black text-brutal-accent-foreground">
            海报兑换券
        </div>
    </ScratchCard>
</template>
```

### 自定义覆盖层

默认涂层使用主题双色斜纹。通过 `overlay-color` 指定纯色，`brush-radius` 控制笔刷半径，单位为像素。

```vue
<script setup lang="ts">
import { ScratchCard } from 'brutx-ui-vue'
</script>

<template>
    <ScratchCard overlay-color="royalblue" :brush-radius="28" class="max-w-sm">
        <p class="grid min-h-40 place-items-center p-4 text-center font-black">任选一张 A3 海报</p>
    </ScratchCard>
</template>
```

## 程序化控制

`revealAll()` 直接揭晓。`reset()` 恢复完整涂层并取消待触发的 `completed` 事件。只读的 `isRevealed` 可以用来切换按钮文字。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, ScratchCard } from 'brutx-ui-vue'

const card = ref<InstanceType<typeof ScratchCard>>()
</script>

<template>
    <div class="grid min-w-0 max-w-sm grid-cols-1 gap-4">
        <ScratchCard ref="card">
            <p class="grid min-h-40 place-items-center p-4 text-center font-black">市集礼券</p>
        </ScratchCard>
        <Button class="justify-self-start" @click="card?.isRevealed ? card.reset() : card?.revealAll()">
            {{ card?.isRevealed ? '再刮一次' : '直接揭晓' }}
        </Button>
    </div>
</template>
```

## API 参考

<span id="暴露的-api"></span>
<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="scratch-card" />

## 可访问性

- 按 `Tab` 聚焦卡片后，用 `Enter` 或空格键揭晓。给触摸用户提供一个直接揭晓按钮，便于跳过拖动。
- 涂层下的内容在揭晓前保持隐藏。揭晓后状态区给出提示，`Tab` 可直接进入结果中的控件。重置时，卡片会接回仍在结果区内的焦点。
- 可用 `aria-describedby` 添加规则说明，组件会一并保留键盘提示。系统偏好减少动态效果时跳过淡出。
