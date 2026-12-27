---
title: Carousel 轮播图
description: 用箭头、缩略图或触摸滑动切换内容，支持循环、暂停播放和自定义导航。
---

# Carousel 轮播图

用 `Carousel` 放置整组内容，每一张放在 `CarouselItem` 里。读者可以左右滑动，用箭头逐张切换，也可以直接选择页点或缩略图。

## 预览

<ComponentPreview>
  <CarouselDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="carousel" />

## 用法

```vue
<script setup lang="ts">
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'

const stops = ['老城', '海岸', '营地']
</script>

<template>
    <Carousel aria-label="沿途停靠点" size="sm">
        <CarouselItem v-for="stop in stops" :key="stop">
            <div class="grid h-full place-items-center bg-brutal-accent p-3 text-xl font-black text-brutal-accent-foreground">
                {{ stop }}
            </div>
        </CarouselItem>
    </Carousel>
</template>
```

## 尺寸

画框高度包含翻页按钮、页点和播放条。图集有固定比例时，用默认尺寸和带宽高比的图片预留高度。

| 尺寸 | 画框高度 |
| --- | --- |
| `default` | 随内容增高 |
| `sm` | `12rem` |
| `md` | `16rem` |
| `lg` | `24rem` |
| `full` | 填满父级的可用高度。父级需要有确定的高度 |

## 子组件

| 组件 | 说明 |
|------|------|
| `Carousel` | 轮播容器，管理滚动逻辑与导航控制 |
| `CarouselItem` | 单张幻灯片容器 |

## 组合式函数

需要自己编排画面和操作栏时，可在 `setup` 顶层调用 `useCarousel`。把 `emblaRef` 绑定到裁剪视口，里面紧跟一条横向轨道，每项占满一页。示例只展示文字。若要在幻灯片里放链接或按钮，建议使用上面的组件，它会自动管理屏外操作的键盘焦点。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
import { useCarousel } from 'brutx-ui-vue/useCarousel'

const stops = ['老城', '海岸', '营地']
const { emblaRef, selectedIndex, canScrollPrev, canScrollNext, scrollPrev, scrollNext } = useCarousel({ loop: true })
</script>

<template>
    <div role="group" aria-label="自定义路线" class="space-y-3">
        <div ref="emblaRef" class="overflow-hidden border-3 border-brutal">
            <div class="flex touch-pan-y touch-pinch-zoom">
                <div
                    v-for="(stop, i) in stops"
                    :key="stop"
                    class="w-full min-w-0 shrink-0 p-6 text-center font-black"
                    :aria-hidden="selectedIndex !== i"
                >
                    {{ stop }}
                </div>
            </div>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" size="sm" :disabled="!canScrollPrev" @click="scrollPrev">上一站</Button>
            <span class="font-mono font-bold tabular-nums" aria-live="polite">{{ selectedIndex + 1 }} / {{ stops.length }}</span>
            <Button type="button" size="sm" :disabled="!canScrollNext" @click="scrollNext">下一站</Button>
        </div>
    </div>
</template>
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
| `selectedIndex` | `Readonly<Ref<number>>` | 从零开始的当前停靠点索引，多张同屏时按停靠点计数 |
| `scrollSnaps` | `DeepReadonly<Ref<readonly number[]>>` | 所有可停靠的滚动位置 |
| `canScrollPrev` | `ComputedRef<boolean>` | 是否可向前滚动（非循环模式下到达首张时为 `false`） |
| `canScrollNext` | `ComputedRef<boolean>` | 是否可向后滚动（非循环模式下到达末张时为 `false`） |
| `scrollPrev()` | `() => void` | 滚动到上一张 |
| `scrollNext()` | `() => void` | 滚动到下一张 |
| `scrollTo(index)` | `(index: number) => void` | 滚动到指定索引 |
| `startAutoplay()` | `() => boolean` | 请求启动自动播放，视口和 Embla 就绪且实际开始计时时返回 `true` |
| `stopAutoplay()` | `() => void` | 停止自动播放 |

> `useCarouselEnhanced` 在相同的操作方法外还提供只读的 `autoplayProgress`。启用 `trackProgress` 后，进度从 0 到 100，按每次实际翻页重新计时。

## 程序化控制

用组件引用读出当前索引，并把站名作为直接跳转的按钮。焦点在轮播本身时，方向键、Home 和 End 也能翻页。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'

const stops = ['老城', '海岸', '营地']
const carousel = ref<InstanceType<typeof Carousel>>()
const current = computed(() => carousel.value?.selectedIndex ?? 0)
</script>

<template>
    <Carousel ref="carousel" aria-label="旅行路线" :show-arrows="false" :show-dots="false">
        <CarouselItem v-for="(stop, i) in stops" :key="stop">
            <div class="bg-brutal-secondary p-6 text-center font-black text-brutal-secondary-foreground">
                {{ i + 1 }} · {{ stop }}
            </div>
        </CarouselItem>
    </Carousel>
    <div class="mt-4 flex flex-wrap justify-center gap-3">
        <Button
            v-for="(stop, i) in stops"
            :key="stop"
            type="button"
            size="sm"
            :variant="i === current ? 'accent' : 'outline'"
            :aria-current="i === current ? 'true' : undefined"
            @click="carousel?.scrollTo(i)"
        >
            {{ stop }}
        </Button>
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

下面的海报轮播提供自动播放、暂停和缩略图导航。`thumbnail` 插槽接管整排导航，`index` 是当前停靠点，`scrollTo` 接受目标索引。自定义时给每个按钮可读名称，并用 `aria-current` 标出当前项。

### 用法

把 `apps/docs/public/gallery/` 复制到应用的 `public/gallery/`，或换成自己的海报地址和替代文本。

```vue
<script setup lang="ts">
import { Button, Carousel, CarouselItem, Image } from 'brutx-ui-vue'

const viewingTimeMs = 6000
const prints = [
    { src: '/gallery/tram.webp', title: '海边电车', alt: '黄色电车正沿山坡驶向海边' },
    { src: '/gallery/lighthouse.webp', title: '海角灯塔', alt: '红白灯塔下的海浪' },
    { src: '/gallery/camp.webp', title: '山湖营地', alt: '雪山脚下的橙色帐篷' },
]
</script>

<template>
    <Carousel
        aria-label="旅行海报"
        loop
        autoplay
        :autoplay-delay="viewingTimeMs"
        :thumbnails="{ show: true }"
        :autoplay-indicator="{ type: 'progress', pauseOnHover: true }"
        :parallax="{ enabled: true, opacity: true }"
    >
        <CarouselItem v-for="print in prints" :key="print.src">
            <Image :src="print.src" :alt="print.alt" class="block aspect-3/2 h-auto rounded-none border-0 shadow-none" />
        </CarouselItem>
        <template #thumbnail="{ index, scrollTo }">
            <Button
                v-for="(print, i) in prints"
                :key="print.src"
                type="button"
                :variant="i === index ? 'accent' : 'outline'"
                :aria-current="i === index ? 'true' : undefined"
                :aria-label="print.title"
                class="h-auto min-w-0 flex-1 p-1"
                @click="scrollTo(i)"
            >
                <img :src="print.src" alt="" draggable="false" class="block aspect-3/2 w-full min-w-0 object-cover">
            </Button>
        </template>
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
| `position` | `'top' \| 'bottom'` | — | 进度条和页码默认在上方，圆点默认在下方 |
| `pauseOnHover` | `boolean` | — | 省略指示器配置时默认悬停暂停。配置了指示器后，设为 `true` 开启 |

### ParallaxEffect

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `enabled` | `boolean` | `false` | 是否启用视差动画 |
| `scale` | `number` | `1.1` | 内容刚进入视口时的缩放倍数，使用正数 |
| `opacity` | `boolean` | `false` | 是否启用透明度过渡 |
| `duration` | `number` | `300` | 动画时长（毫秒） |
| `easing` | `string` | `'ease-out'` | 单个 CSS 缓动函数，浏览器拒绝该值时直接显示内容 |

## 可访问性

- 拖动画面时自动播放暂停。松手或取消手势后，若焦点和悬停等条件允许，从当前页重新计时。纵向滑动仍然可以滚动页面。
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
- 入场效果作用于 `CarouselItem` 的直接子元素。可用块级元素包裹一张图和说明，让它们一起缩放、淡入。已经可见的内容保持原样。聚焦、开启减少动态效果或设 `duration` 为 0 时，内容立即显示。

## 常见问题

**启用循环后，为什么有时看不到箭头？**

当所有图片都能放进同一屏时，轮播会收起导航和指示器并停止计时。如果可以翻页，但内容宽度不足以首尾循环，箭头会在实际边界处禁用。自定义按钮可以读取 `canScrollPrev` 和 `canScrollNext`。

**为什么自动播放暂停了？**

检查系统的减少动态效果设置，以及键盘焦点或指针是否还在轮播内。切到其他标签页时，轮播也会暂停。返回后，如果没有手动停播、未到末页且满足其他播放条件，轮播会从当前页重新计时。非循环轮播可按从头播放按钮，也可以先调用 `scrollTo(0)`，再调用 `startAutoplay()`。

**如何在翻页时执行自定义逻辑？**

在程序化控制示例中，从 `vue` 导入 `watch`，用 `watch(current, handleChange)` 接收索引变化。使用 `useCarousel` 时可直接监听它返回的 `selectedIndex`。索引表示滚动目标，切换动画此时可能还在继续。
