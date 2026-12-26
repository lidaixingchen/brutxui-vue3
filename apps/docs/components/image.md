---
title: Image 图片
description: 新粗野主义风格的图片组件，支持懒加载、备用图、大图预览与多种交互操作。
---

# Image 图片

新粗野主义风格的图片展示组件，支持 IntersectionObserver 懒加载、加载失败备用图、大图预览模态框（含放大/缩小/旋转/翻转/拖拽），以及粗边框硬阴影搭配斜线噪点的占位背景。

## 预览

<ComponentPreview>
  <ImageDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="image" />

## 用法

### 基础用法

传入 `src` 和 `alt` 即可使用，通过 `fit` 控制图片填充模式：

```vue
<script setup>
import { Image } from 'brutx-ui-vue'
</script>

<template>
    <Image src="/photo.jpg" alt="示例图片" fit="cover" class="w-64 h-48" />
</template>
```

### 懒加载

设置 `loading="lazy"` 后，图片进入视口时才加载。可在外层按素材比例预留空间，让下方内容在加载前后保持原位。示例使用 800 × 500 素材，对应 `aspect-8/5`。更换图片时请同步调整宽高比。

```vue
<template>
    <div class="w-full aspect-8/5">
        <Image src="/large-photo.jpg" alt="山间小径" loading="lazy" class="block" />
    </div>
</template>
```

### 备用图

当主图加载失败时，自动切换到 `fallback` 指定的备用图片：

```vue
<template>
    <Image
        src="/broken-url.jpg"
        alt="测试备用图"
        fallback="/fallback.jpg"
        class="w-64 h-48"
    />
</template>
```

### 大图预览

启用 `preview` 后，点击缩略图即可打开全屏预览。传入 `previewSrcList` 还能在多张图片之间切换。

```vue
<script setup>
import { Image } from 'brutx-ui-vue'

const images = ['/photo1.jpg', '/photo2.jpg', '/photo3.jpg']
</script>

<template>
    <div class="flex gap-4">
        <Image
            v-for="img in images"
            :key="img"
            :src="img"
            :alt="img"
            :preview="true"
            :preview-src-list="images"
            class="w-32 h-32"
        />
    </div>
</template>
```

预览模态框内支持以下操作：
- 放大/缩小（通过工具栏按钮，倍率受 `zoomRate` 控制）
- 向左/向右旋转 90°
- 水平翻转
- 用鼠标拖拽或单指滑动查看放大后超出预览框的区域。缩小后，能完整放入预览框的方向会自动居中。
- `ArrowLeft` / `ArrowRight` 切换上/下一张
- `Escape` 关闭预览
- 设置 `hideOnClickModal` 为 `true` 可点击遮罩关闭

### 自定义占位和错误插槽

通过 `placeholder` 和 `error` 插槽自定义加载中和加载失败的展示内容：

```vue
<template>
    <Image src="/photo.jpg" alt="自定义插槽示例" class="w-64 h-48">
        <template #placeholder>
            <div class="absolute inset-0 flex items-center justify-center bg-brutal-muted">
                <span class="font-bold">正在加载...</span>
            </div>
        </template>
        <template #error>
            <div class="absolute inset-0 flex items-center justify-center bg-brutal-destructive/10">
                <span class="text-brutal-destructive font-bold">图片加载失败</span>
            </div>
        </template>
    </Image>
</template>
```

## 数据类型

```ts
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

- 可预览的缩略图提供独立按钮，按 `Tab` 到达后用 `Enter` 或空格键打开。预览中用左右方向键切换图片，按 `Escape` 关闭并回到原缩略图。如果原图已加载失败，焦点会回到图片容器。
- **ARIA 属性**：预览模态框中的关闭、上一张、下一张按钮均带有 `aria-label` 属性；始终建议提供有意义的 `alt` 文本，以便屏幕阅读器和图片加载失败时使用
- **焦点管理**：预览模态框使用 reka-ui 的 `FocusScope` 组件，启用 `trapped` 和 `loop` 模式，确保焦点不会逃逸到模态框之外

## 常见问题

**Q: 设置 `loading="lazy"` 后图片不显示？**

A: 懒加载依赖 IntersectionObserver，需要确保组件容器有确定的尺寸（通过 `class` 或父容器设定宽高）。如果容器尺寸为零，IntersectionObserver 不会触发回调。

**Q: 点击预览后如何切换图片？**

A: 传入 `previewSrcList` 后，用左右箭头按钮或方向键循环切图。打开时优先定位到与 `src` 匹配的图片，否则从 `initialIndex` 指定的位置开始，越界时定位到最近的首项或末项。列表为空时预览当前缩略图。

**Q: 预览中有图片加载失败怎么办？**

A: 主图已切换到 `fallback` 时，单图预览和图库中对应 `src` 的那一项都会显示备用图。独立的预览地址仍按原列表加载。图库单项失败时，画框内提示加载失败，缩放、旋转和翻转暂停使用。仍可切换图片或关闭预览，缩略图的 `error` 事件只报告缩略图自身的加载结果。

**Q: `fallback` 图片也加载失败会怎样？**

A: 组件会显示 `error` 插槽的内容或默认错误占位，并触发 `error` 事件。主图与备用图指向同一地址时，一次失败即可进入错误状态。此时可更换 `fallback` 加载另一张备用图。
