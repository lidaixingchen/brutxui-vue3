---
title: Carousel 轮播图
description: 基于 Embla Carousel 的高性能轮播组件，支持自动播放、循环、小圆点导航与新粗野主义视觉风格。
---

# Carousel 轮播图

由 Embla Carousel 驱动的触摸友好型轮播组件，具备流畅的物理滑动惯性，适用于图片画廊、产品展示、功能介绍等场景。

## 预览

<ComponentPreview>
  <CarouselDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="carousel" />

## 用法

```vue
<script setup>
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'
</script>

<template>
    <Carousel :loop="true" :autoplay="true" :autoplay-delay="3000" size="md">
        <CarouselItem>
            <div class="w-full h-full flex items-center justify-center bg-brutal-primary border-3 border-brutal">
                幻灯片 1
            </div>
        </CarouselItem>
        <CarouselItem>
            <div class="w-full h-full flex items-center justify-center bg-brutal-secondary border-3 border-brutal">
                幻灯片 2
            </div>
        </CarouselItem>
    </Carousel>
</template>
```

## 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸 |
| `md` | 中等尺寸 |
| `lg` | 大尺寸 |
| `full` | 全屏高度 |
| `default` | 默认尺寸 |

## 子组件

| 组件 | 说明 |
|------|------|
| `Carousel` | 轮播容器，管理滚动逻辑与导航控制 |
| `CarouselItem` | 单张幻灯片容器 |

## 组合式函数

`Carousel` 组件内部逻辑已抽取为独立的 `useCarousel` 组合式函数，可单独使用以构建完全自定义的轮播 UI。它基于 `embla-carousel-vue` 封装，内置自动播放、循环控制、选中索引追踪，并自动遵守 `prefers-reduced-motion` 系统偏好（启用减少动效时会停止自动播放并禁用过渡动画）。

```ts
import { useCarousel } from 'brutx-ui-vue/useCarousel'
import type { UseCarouselOptions } from 'brutx-ui-vue/useCarousel'

const options: UseCarouselOptions = {
    loop: true,
    autoplay: true,
    autoplayDelay: 3000,
}

const {
    emblaRef,        // 绑定到轮播容器的 ref
    selectedIndex,   // 当前选中幻灯片索引
    scrollSnaps,     // 所有滚动停靠点
    canScrollPrev,   // 是否可向前滚动
    canScrollNext,   // 是否可向后滚动
    scrollPrev,      // 滚动到上一张
    scrollNext,      // 滚动到下一张
    scrollTo,        // 滚动到指定索引
    startAutoplay,   // 启动自动播放
    stopAutoplay,    // 停止自动播放
} = useCarousel(options)
```

### 选项

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `loop` | `MaybeRefOrGetter<boolean \| undefined>` | `false` | 是否开启首尾循环滚动 |
| `autoplay` | `MaybeRefOrGetter<boolean \| undefined>` | `false` | 是否自动播放 |
| `autoplayDelay` | `MaybeRefOrGetter<number \| undefined>` | `3000` | 自动播放间隔（毫秒） |
| `autoplayPaused` | `MaybeRefOrGetter<boolean \| undefined>` | `false` | 暂停自动播放并保留播放意图，可用于悬停、焦点等交互条件 |

### 返回值

| 属性 | 类型 | 说明 |
|------|------|------|
| `emblaRef` | `Ref<HTMLElement \| undefined>` | 绑定到轮播容器的 ref（传给 `<template>` 中的容器元素） |
| `selectedIndex` | `Ref<number>` | 当前选中幻灯片索引 |
| `scrollSnaps` | `Ref<number[]>` | 所有可停靠的滚动位置 |
| `canScrollPrev` | `ComputedRef<boolean>` | 是否可向前滚动（非循环模式下到达首张时为 `false`） |
| `canScrollNext` | `ComputedRef<boolean>` | 是否可向后滚动（非循环模式下到达末张时为 `false`） |
| `scrollPrev()` | `() => void` | 滚动到上一张 |
| `scrollNext()` | `() => void` | 滚动到下一张 |
| `scrollTo(index)` | `(index: number) => void` | 滚动到指定索引 |
| `startAutoplay()` | `() => boolean` | 请求启动自动播放，视口和 Embla 就绪且实际开始计时时返回 `true` |
| `stopAutoplay()` | `() => void` | 停止自动播放 |

> 提示：`useCarousel` 会在内部 `onMounted` 注册 Embla 事件、`onUnmounted` 清理监听与计时器，必须在 `setup` 顶层调用。

## 程序化控制

Carousel 通过 `defineExpose` 暴露了一组方法与状态，可通过组件 `ref` 在父组件中主动控制轮播的滚动与读取当前状态，无需自行接管 Embla 实例。

```vue
<script setup>
import { ref } from 'vue'
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'

const carouselRef = ref()
</script>

<template>
    <Carousel ref="carouselRef" :loop="true">
        <CarouselItem v-for="i in 5" :key="i">
            <div class="w-full h-full flex items-center justify-center">幻灯片 {{ i }}</div>
        </CarouselItem>
    </Carousel>

    <div class="flex gap-2 mt-4">
        <button @click="carouselRef?.scrollPrev()">上一张</button>
        <button @click="carouselRef?.scrollNext()">下一张</button>
        <button @click="carouselRef?.scrollTo(0)">回到首张</button>
    </div>
</template>
```

## API 参考

<span id="暴露的-api"></span>
<span id="carousel"></span>
<span id="carouselitem"></span>
<span id="插槽"></span>
<span id="carousel-1"></span>
<span id="carouselitem-1"></span>
<span id="基础-props"></span>
<span id="暴露的-api-1"></span>
<span id="插槽-1"></span>

<ComponentApi name="carousel" />

## Carousel 增强能力

`Carousel` 已内置**缩略图导航**、**自动播放指示器**（进度条/圆点/分数）与**视差动画**效果，适用于图片画廊、产品展示等需要更丰富交互的场景。

### 用法

```vue
<script setup>
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'
</script>

<template>
    <Carousel
        :loop="true"
        :autoplay="true"
        :autoplay-delay="3000"
        size="md"
        :thumbnails="{ show: true, position: 'bottom', size: 'sm', gap: 8, highlightCurrent: true }"
        :autoplay-indicator="{ type: 'progress', position: 'top', pauseOnHover: true }"
        :parallax="{ enabled: true, scale: 1.05, opacity: true, duration: 400 }"
    >
        <CarouselItem v-for="slide in slides" :key="slide.label">
            <div class="w-full h-full flex items-center justify-center">{{ slide.label }}</div>
        </CarouselItem>
    </Carousel>
</template>
```

### CarouselThumbnails

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `show` | `boolean` | `false` | 是否显示缩略图 |
| `position` | `'bottom' \| 'left' \| 'right'` | `'bottom'` | 缩略图位置 |
| `size` | `'sm' \| 'md' \| 'lg'` | `'sm'` | 缩略图尺寸 |
| `gap` | `number` | `8` | 缩略图间距（像素） |
| `highlightCurrent` | `boolean` | `true` | 是否高亮当前缩略图 |

### AutoplayIndicator

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `type` | `'progress' \| 'dots' \| 'fraction'` | —（必填） | 指示器类型：进度条 / 圆点 / 分数 |
| `position` | `'top' \| 'bottom'` | — | 指示器位置 |
| `pauseOnHover` | `boolean` | — | 鼠标悬停时暂停自动播放 |

### ParallaxEffect

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `enabled` | `boolean` | `false` | 是否启用视差动画 |
| `scale` | `number` | `1.1` | 幻灯片缩放比例 |
| `opacity` | `boolean` | `false` | 是否启用透明度过渡 |
| `duration` | `number` | `300` | 动画时长（毫秒） |
| `easing` | `string` | `'ease-out'` | CSS 缓动函数 |

## 可访问性

- 翻页按钮和页点位于画面下方，高度预设包含导航栏。除 `full` 外，显示播放按钮时画框至少高 `9rem`，仅显示页码时至少高 `8rem`。
- 可自动播放时，轮播提供暂停和继续按钮。到达末页后，可以从头播放。手动暂停后，移出焦点、移开指针或切换标签页都会保持停止。
- 播放或导航按钮在聚焦时被移除或禁用，焦点会移至当前页点、缩略图或轮播本身。
- 翻页箭头和导航圆点都有可读名称。当前圆点带有 `aria-current="true"`。圆点较多时可横向滚动，切换后当前圆点会进入可视范围。
- 用 `aria-label` 或 `aria-labelledby` 为轮播和图片命名。每张幻灯片默认朗读它在整组中的位置，支持多张同屏。
- 幻灯片移出视口或只剩不足 1% 的边缘时，会暂时退出 Tab 和辅助技术的浏览顺序。为某张幻灯片设置 `:aria-hidden="true"` 也会停用它内部的操作。
- 关闭箭头、导航圆点和缩略图后，按 Tab 可聚焦轮播。左右方向键按画面方向翻页，Home 和 End 分别跳到开头和末尾。图片内的操作保留自己的按键行为。
- **动效降级**：组件尊重 `prefers-reduced-motion` 系统设置。当用户启用"减少动态效果"时（由内部 `useCarousel` 组合式函数通过 `useReducedMotion` 监听）：
  - **停止自动播放**：`autoplay` 不再触发，已有的定时器会被清除
  - 启用减少动态效果时，正在切换的画面立即就位。使用箭头、页点、缩略图或公开方法翻页时直接跳转。
  - 恢复动效后，下次翻页使用原有过渡时长。启用自动播放且满足播放条件时，从当前项重新计时。

键盘焦点进入轮播时会临时暂停。未配置指示器时，鼠标悬停也会暂停。配置指示器后，用 `autoplayIndicator.pauseOnHover` 开启悬停暂停。焦点和指针都离开后，自动播放从当前页重新计时。主动选择继续或从头播放会立即生效，焦点移到其他控件或指针移入内容时再次遵循暂停条件。

### 增强能力额外说明

- 缩略图按钮使用 `carousel.goToSlide` 提供本地化名称，并通过高亮和 `aria-current="true"` 表示当前项。
- `thumbnails.position` 的 `left` 和 `right` 对应画面的物理左侧和右侧。侧栏与画面等高，当容器宽度小于 `16rem` 时自动移到画面下方。底部缩略图保持单行，可以横向滚动。翻页或调整容器大小时，导航栏会露出当前项，键盘操作时优先显示焦点所在项。
- **导航去重**：当缩略图显示时，默认底部圆点导航自动隐藏（`showDots` 与 `thumbnails.show` 互斥），避免重复导航
- **自动播放指示器**：进度条 / 分数 / 圆点均为装饰性视觉元素（`<div>`），不提供交互，不抢夺焦点
- **视差动画**：通过 CSS 变量驱动，继承 `useCarousel` 的 `prefers-reduced-motion` 处理，启用减少动效时视差缩放与透明度过渡同样被禁用

## 常见问题

**启用循环后，为什么有时看不到箭头？**

当所有图片都能放进同一屏时，轮播会收起导航和指示器并停止计时。如果可以翻页，但内容宽度不足以首尾循环，箭头会在实际边界处禁用。自定义按钮可以读取 `canScrollPrev` 和 `canScrollNext`。

**Q: 自动播放在某些设备上不生效，是什么原因？**

A: 启用系统的「减少动态效果」时，轮播会暂停自动播放。页面隐藏时，轮播保留当前幻灯片并清零进度。页面重新可见且其他暂停条件解除后，从当前幻灯片按完整间隔继续播放。手动停播或非循环播放到达末张后，切换标签页会保持停止状态。需要重新播放时，可以调用 `startAutoplay()` 或重新开启 `autoplay`。非循环轮播需要先切换到可向后滚动的位置。

**Q: 如何在轮播切换时执行自定义逻辑？**

A: 通过 `ref` 获取组件实例后，可以监听 `selectedIndex` 的变化。也可以使用 `useCarousel` 组合式函数自行构建轮播 UI，它暴露了完整的 Embla 事件接口，可以注册 `select`、`scroll` 等事件回调。
