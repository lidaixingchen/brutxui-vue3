---
title: Card3D 3D 悬浮卡片
description: 3D 物理悬浮卡片，鼠标悬停时产生 3D 旋转偏转与反向阴影投影。
---

# Card3D 3D 悬浮卡片

卡面跟随鼠标轻微偏转，硬阴影向反方向移动。点按或使用键盘也可以激活卡片。

## 预览

<ComponentPreview>
  <Card3DDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="card-3d" />

## 用法

```vue
<script setup lang="ts">
import { Card3D } from 'brutx-ui-vue/card-3d'
</script>

<template>
    <Card3D class="w-full max-w-sm">
        <div class="space-y-2 p-4">
            <h3 class="text-lg font-black">印刷工坊</h3>
            <p class="text-sm">从中心向边缘移动鼠标，观察阴影的方向。</p>
        </div>
    </Card3D>
</template>
```

## 变体

### 阴影变体

`shadow` 决定静止时的阴影偏移，组件会在右侧和底部留出对应空间。

| 变体 | 偏移 |
| --- | --- |
| `default` | 4 px |
| `lg` | 8 px |
| `xl` | 12 px |

`maxRotation` 和 `shadowOffset` 分别指定指针从中心移到边缘时的最大角度和阴影位移。`scale` 是悬停时的目标比例。在视口边缘或滚动容器中，卡片会限制投影宽度，避免引入横向滚动。

### 颜色变体

`variant` 在 `default`、`primary`、`accent`、`muted` 之间切换。每种变体使用主题中配对的背景色和文字色。

```vue
<script setup lang="ts">
import { Card3D } from 'brutx-ui-vue/card-3d'
</script>

<template>
    <Card3D variant="primary" shadow="lg" class="w-full max-w-sm">
        <div class="p-4">
            <h3 class="text-lg font-black">丝网印刷</h3>
            <p>周六下午 · 工作室</p>
        </div>
    </Card3D>
</template>
```

## 可点击

启用 `clickable` 后，点击、按下 Enter 或松开空格都能触发 `click`。按住按键只激活一次。辅助技术派发的独立点击也有效。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card3D } from 'brutx-ui-vue/card-3d'

const selected = ref(false)
</script>

<template>
    <Card3D
        clickable
        aria-label="活字排版"
        :aria-pressed="selected"
        :variant="selected ? 'accent' : 'default'"
        @click="selected = !selected"
    >
        <div class="space-y-2 p-4">
            <p class="text-lg font-black">活字排版</p>
            <p>{{ selected ? '已选，点按取消' : '选择场次' }}</p>
        </div>
    </Card3D>
</template>
```

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="card-3d" />

## 可访问性

- 卡片组使用当前语言的名称。用 `aria-label` 或 `aria-labelledby` 为主操作命名，尤其是在卡面只有图片时。
- 卡面含有其他控件时，主操作使用独立按钮，默认优先读取标题。操作内部控件不会激活主操作。
- 触摸滚动和系统“减少动态效果”偏好都会让卡面保持静止，仍可点按。`disabled` 同时停用偏转和卡片主操作。
