---
title: NoiseBackground 噪点背景
description: 基于 SVG feTurbulence 滤镜的噪点纹理背景组件，支持动画效果和多种配置。
---

# NoiseBackground 噪点背景

为卡片、海报和色块添加纸张纹理。切换噪点类型、调整不透明度，也可以打开动画观察纹理变化。

## 预览

<ComponentPreview>
    <NoiseBackgroundDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="noise-background" />

## 用法

```vue
<script setup lang="ts">
import { NoiseBackground } from 'brutx-ui-vue'
</script>

<template>
    <NoiseBackground rounded="default" :opacity="0.3" class="border-3 border-brutal bg-brutal-accent p-6 shadow-brutal">
        <span class="inline-block bg-brutal-bg px-2 py-1 font-black text-brutal-fg">纸张样本</span>
    </NoiseBackground>
</template>
```

### 动画效果

用 `animated` 播放或暂停。`animation-duration` 控制每个周期的秒数，`animation-range` 控制频率变化的幅度。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, NoiseBackground } from 'brutx-ui-vue'

const playing = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 justify-items-start gap-4">
        <NoiseBackground :animated="playing" :animation-duration="6" :animation-range="0.2" class="w-full bg-brutal-primary p-6">
            <span class="inline-block bg-brutal-bg px-2 py-1 font-black text-brutal-fg">细砂</span>
        </NoiseBackground>
        <Button class="motion-reduce:hidden" @click="playing = !playing">
            {{ playing ? '暂停动画' : '播放动画' }}
        </Button>
    </div>
</template>
```

### 自定义噪点类型

```vue
<script setup lang="ts">
import { NoiseBackground } from 'brutx-ui-vue'
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <NoiseBackground type="fractalNoise" :frequency="0.65" :opacity="0.6" class="bg-brutal-secondary p-4">
            <span class="inline-block bg-brutal-bg px-2 font-bold text-brutal-fg">分形噪声</span>
        </NoiseBackground>
        <NoiseBackground type="turbulence" :frequency="0.045" :opacity="0.6" class="bg-brutal-secondary p-4">
            <span class="inline-block bg-brutal-bg px-2 font-bold text-brutal-fg">湍流</span>
        </NoiseBackground>
    </div>
</template>
```

### 圆角变体

```vue
<script setup lang="ts">
import { NoiseBackground } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <NoiseBackground rounded="default" class="size-24 border-3 border-brutal bg-brutal-primary" />
        <NoiseBackground rounded="full" class="size-24 border-3 border-brutal bg-brutal-accent" />
    </div>
</template>
```

## API 参考

<span id="插槽"></span>

<ComponentApi name="noise-background" />

## 噪点类型说明

| 类型 | 说明 | 适用场景 |
|------|------|----------|
| `fractalNoise` | 分形噪声，柔和自然 | 通用背景、卡片装饰 |
| `turbulence` | 湍流效果，纹理更明显 | 特殊效果、艺术风格 |

## 可访问性

- 系统偏好减少动态效果时，纹理保留在基础频率。播放控件可使用 `motion-reduce:hidden`，保留配色和不透明度等静态设置。
- 噪点层忽略指针事件。插槽中的按钮和焦点环可伸出圆角边缘。需要一并裁切内容时，在根元素上添加 `overflow-hidden`。
- 在浓重的纹理上为文字加一块纯色底，确保字形清晰。

## 样式定制

### 圆角变体 CSS 类

| 变量 | CSS 类 |
|------|--------|
| `none` | `rounded-none` |
| `default` | `rounded-brutal` |
| `lg` | `rounded-brutal` |
| `full` | `rounded-full` |

## 常见问题

**怎样调节颗粒大小？**

调低 `frequency` 可得到更大的色块，提高则产生更密的颗粒。`octaves` 越大，纹理层次越丰富，绘制开销也随之增加。

**为什么开启动画后纹理仍然静止？**

检查系统动态效果偏好、不透明度、基础频率、振幅和周期。动画仅在容器可见、页面处于前台且参数允许产生变化时播放。
