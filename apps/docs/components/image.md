---
title: Image 图片
description: 新粗野主义风格的图片组件，支持懒加载、备用图、大图预览与多种交互操作。
---

# Image 图片

用粗边框和硬阴影呈现图片。为网速较慢或图片失效的情况设置占位与备用图，启用预览后可用触摸、鼠标或键盘查看细节。

## 预览

<ComponentPreview>
  <ImageDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="image" />

## 用法

### 基础用法

用 `alt` 描述图片内容。`fit="cover"` 填满画框，`fit="contain"` 保留整幅画面。图片默认适应父容器的宽度。

示例使用 `/gallery/` 下的三幅插图。可以把文档项目的 `apps/docs/public/gallery/` 复制到应用的 `public/gallery/`，也可以换成自己的图片地址和说明。

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'
</script>

<template>
    <Image
        src="/gallery/tram.webp"
        alt="黄色电车驶过海边街道"
        fit="contain"
        class="block aspect-video h-auto max-w-sm"
    />
</template>
```

### 懒加载

设置 `loading="lazy"` 后，图片进入视口时才开始请求。按原图 1536 × 1024 的比例预留空间，可避免加载后下方内容跳动。

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'
</script>

<template>
    <Image
        src="/gallery/lighthouse.webp"
        alt="海浪拍打灯塔下的礁石"
        loading="lazy"
        class="block aspect-3/2 h-auto max-w-sm"
    />
</template>
```

### 备用图

下面的主图故意使用空的图片数据。主图加载失败后，组件会自动尝试 `fallback` 指定的图片。

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'
</script>

<template>
    <Image
        src="data:image/png;base64,"
        fallback="/gallery/camp.webp"
        alt="暮色中，橙色帐篷立在湖边"
        class="block aspect-3/2 h-auto max-w-sm"
    />
</template>
```

### 大图预览

给每张缩略图传入同一组 `previewSrcList`。选择缩略图时，画廊会从相同 `src` 的图片打开。列表可混用地址字符串和 `{ src, alt }`，为每张图提供独立说明更方便辨认。

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'

const prints = [
    { src: '/gallery/tram.webp', alt: '海边街道上的黄色电车' },
    { src: '/gallery/lighthouse.webp', alt: '礁石上的红白灯塔' },
    { src: '/gallery/camp.webp', alt: '湖边的橙色帐篷' },
]
</script>

<template>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-4">
        <Image
            v-for="print in prints"
            :key="print.src"
            :src="print.src"
            :alt="print.alt"
            :preview-src-list="prints"
            preview
            class="block aspect-square h-auto"
        />
    </div>
</template>
```

- 使用工具栏缩放、左右旋转 90° 或水平翻转。`zoomRate` 控制每步倍率，缩放范围为 20% 至 1000%。
- 放大后，拖动图片或按住 `Shift` 加方向键查看画框外的细节。点按倍率可重置缩放、旋转、翻转和位置。
- 用左右方向键切图，每张图都从初始视角开始。按 `Escape` 关闭。设置 `hideOnClickModal` 还可点按遮罩关闭。

### 自定义占位和错误插槽

`placeholder` 在加载中显示，`error` 在所有候选地址都失败后显示。自定义错误内容应保留原图的说明。

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'

const description = '湖边营地'
const message = `${description} · 图片加载失败`
</script>

<template>
    <Image src="data:image/png;base64," :alt="description" class="block h-44 max-w-sm">
        <template #placeholder>
            <div role="status" class="grid size-full place-items-center bg-brutal-muted font-bold">
                加载中…
            </div>
        </template>
        <template #error>
            <div role="img" :aria-label="message" class="grid size-full place-items-center bg-brutal-destructive p-3 text-center font-bold text-brutal-destructive-foreground">
                {{ message }}
            </div>
        </template>
    </Image>
</template>
```

## 数据类型

```ts
type PreviewEntry = string | { src: string, alt?: string }
type ImageFit = 'fill' | 'contain' | 'cover' | 'none' | 'scale-down'
```

| 值 | 说明 |
|------|------|
| `'fill'` | 拉伸填满容器，不保持宽高比 |
| `'contain'` | 保持宽高比缩放，确保图片完整显示 |
| `'cover'` | 保持宽高比缩放，填满容器（可能裁剪） |
| `'none'` | 保持原始尺寸 |
| `'scale-down'` | 类似 `contain`，但不会放大超过原始尺寸 |

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="image" />

## 可访问性

- 按 `Tab` 聚焦缩略图，按 `Enter` 或空格键打开预览。焦点在预览操作中循环，关闭后回到原缩略图。若缩略图已加载失败，焦点会回到图片容器。
- 每张图都应有与内容对应的替代文本。切图会播报位置和说明。放大或缩小到极限后，焦点仍停留在当前按钮上。

## 常见问题

**Q: 设置 `loading="lazy"` 后图片不显示？**

先确认画框已进入视口，再检查图片地址和实际尺寸。用 `aspect-3/2 h-auto` 预留比例，或给父容器设置明确的宽高。

**Q: 点击预览后如何切换图片？**

A: 传入 `previewSrcList` 后，用左右箭头按钮或方向键循环切图。打开时优先定位到与 `src` 匹配的图片，否则从 `initialIndex` 指定的位置开始，越界时定位到最近的首项或末项。列表为空时预览当前缩略图。

**Q: 预览中有图片加载失败怎么办？**

A: 主图已切换到 `fallback` 时，单图预览和图库中对应 `src` 的那一项都会显示备用图。独立的预览地址仍按原列表加载。图库单项失败时，画框内提示加载失败，缩放、旋转和翻转暂停使用。切换到其他图片后再切回即可重试，也可直接关闭预览。缩略图的 `error` 事件只报告缩略图自身的加载结果。

**Q: `fallback` 图片也加载失败会怎样？**

A: 组件会显示 `error` 插槽的内容或默认错误占位，并触发 `error` 事件。主图与备用图指向同一地址时，一次失败即可进入错误状态。此时可更换 `fallback` 加载另一张备用图。
