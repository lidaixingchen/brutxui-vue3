---
title: Watermark 水印
description: 在内容上平铺文字、印章或图片，可调节角度和间距，保持原有控件可操作。
---

# Watermark 水印

在校样、报表或图片上平铺文字、印章或图片。水印层会让点击穿过，内容仍能选中，按钮仍能操作。

## 预览

<ComponentPreview>
  <WatermarkDemo />
</ComponentPreview>

修改水印文字，拖动滑块调整角度，也可以按方向键微调。清空文字即可查看原稿。

## 安装

<InstallationTabs componentName="watermark" />

## 用法

### 文字水印

水印覆盖宿主的内容区域。给内容留出足够的高度，方便看到平铺效果。

```vue
<script setup lang="ts">
import { Watermark } from 'brutx-ui-vue/watermark'
</script>

<template>
    <Watermark content="校样">
        <article class="min-h-48 p-6">
            <h3 class="text-xl font-black">城市夜行</h3>
            <p>A3 海报 · 双色套印</p>
        </article>
    </Watermark>
</template>
```

### 多行文字和旋转

用数组指定多行文字。长词会按完整字符换行，图块随旋转后的尺寸调整。`gap` 控制相邻图块的横向和纵向间距。

```vue
<script setup lang="ts">
import { Watermark } from 'brutx-ui-vue/watermark'

const gap: [number, number] = [36, 40]
</script>

<template>
    <Watermark
        :content="['校样', '#024']"
        :rotate="-15"
        :gap="gap"
        :font="{ fontSize: '1em', fontWeight: 'bold' }"
    >
        <p class="min-h-56 p-6">请核对海报尺寸和印刷数量。</p>
    </Watermark>
</template>
```

### 印章

`seal` 为文字添加双圆环和五角星。图案仅用于装饰，重要状态也应在正文中写明。

```vue
<script setup lang="ts">
import { Watermark } from 'brutx-ui-vue/watermark'
</script>

<template>
    <Watermark seal content="已核对" :rotate="0">
        <p class="min-h-52 p-6 font-bold">印刷规格已核对，等待排期。</p>
    </Watermark>
</template>
```

### 图片和备用文字

用 `image` 传入图片 URL 或 Data URL。`width` 和 `height` 控制图片绘制尺寸，建议与原图比例一致。跨域图像需要允许匿名请求。加载期间和加载失败时显示 `content`，文字为空时隐藏装饰层。

## API 参考

<span id="watermark"></span>

<ComponentApi name="watermark" />

### WatermarkFont 类型定义

```ts
interface WatermarkFont {
    color?: string
    fontSize?: number | string
    fontWeight?: 'normal' | 'light' | 'weight' | 'bold' | number
    fontStyle?: 'normal' | 'italic' | 'oblique'
    fontFamily?: string
}
```

默认文字使用主题前景色和 15% 不透明度。显式颜色按传入值绘制。字号支持数字、`px`、`em`、`rem` 和 `pt`。`em` 按水印容器的字号换算，`rem` 按文档根元素换算。字重可传数字，`light` 对应 300，`weight` 按常规字重绘制。

## 图层与使用边界

- `zIndex` 控制水印在容器内部的层级。需要裁剪插槽内容时，可在外层设置 `overflow-hidden`。
- Canvas 不可用时，文字与印章可改用 SVG 绘制。
- 浏览器支持 `MutationObserver` 时，组件能在装饰节点被移除或样式改变后重建图层。水印用于标识内容，无法阻止截图或复制。

## 可访问性

装饰层已从辅助技术的阅读顺序中移除。请在浅色和深色主题中核对正文对比度，并保留控件的键盘焦点标记。
