---
title: BeforeAfter 对比滑块
description: 用拖动和键盘对比两张图片，支持水平、垂直、锁定和缺图反馈。
---

# BeforeAfter 对比滑块

移动分割线，查看同一幅画面处理前后的差异。`before` 是底图，`after` 是覆盖在上面的效果图。滑块值表示效果图可见的百分比，0% 只显示底图，100% 只显示效果图。

## 预览

<ComponentPreview>
  <BeforeAfterDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="before-after" />

## 用法

示例使用同一张海报，给底图加上灰度滤镜。将 `apps/docs/public/gallery/tram.webp` 复制到项目的 `public/gallery/`，或替换为自己的图片地址。比较两张不同的图片时，选择构图一致的素材并移除 `grayscale` 类。

```vue
<script setup lang="ts">
import { BeforeAfter } from 'brutx-ui-vue'

const print = '/gallery/tram.webp'
</script>

<template>
    <BeforeAfter
        :before="print"
        :after="print"
        before-alt="海边电车的黑白稿"
        after-alt="黄色电车驶向蓝色海湾"
        aria-label="对比电车海报配色"
        class="[&>img]:grayscale"
    />
</template>
```

### 垂直方向

设置 `orientation="vertical"` 后，向下拖动会露出更多效果图。用 `v-model` 读取或设置分割位置，切换 `disabled` 可以锁定和解锁。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { BeforeAfter, Button } from 'brutx-ui-vue'

const print = '/gallery/tram.webp'
const position = ref(40)
const locked = ref(false)
</script>

<template>
    <div class="grid min-w-0 gap-4">
        <BeforeAfter
            v-model="position"
            :before="print"
            :after="print"
            before-alt="黑白电车海报"
            after-alt="彩色电车海报"
            aria-label="比较两种印刷效果"
            orientation="vertical"
            :disabled="locked"
            class="[&>img]:grayscale"
        />
        <Button type="button" variant="outline" @click="locked = !locked">
            {{ locked ? '解锁' : '锁定' }} {{ position }}%
        </Button>
    </div>
</template>
```

## 变体

两种方向都按画面坐标移动，页面切换到从右向左排版时，起点保持不变。

| 方向 | 0% → 100% | 增加可见区域 |
| --- | --- | --- |
| `horizontal` | 从左到右 | `→` |
| `vertical` | 从上到下 | `↓` |

## API 参考

<span id="事件"></span>

<ComponentApi name="before-after" />

## 可访问性

- 按 `Tab` 聚焦滑块，外框会显示焦点环。使用方向键调整分割线，`Home` 和 `End` 分别定位到 0% 和 100%。垂直模式下，`PageUp` 增加 10 个百分点，`PageDown` 减少 10 个百分点。
- 用 `before-alt` 和 `after-alt` 描述两张图的差别。用 `aria-labelledby` 关联可见标题，或通过 `aria-label` 命名滑块。`aria-describedby` 可关联操作提示，滑块会提供效果图可见的百分比。
- 锁定时显示锁形图标，停止响应键盘和指针操作。系统启用减少动态效果后，分割线和裁切区域会直接跟随输入。

## 常见问题

### 为什么还看不到滑块？

两张图片都加载完成后才会显示滑块。如果只有一张可用，组件展示整张可用图片并提示另一张的状态。两张都失败时显示统一的错误提示。换成可用的图片地址后，滑块回到之前的位置。

### 如何让图片对齐？

首次加载时，水平画布预留 16:9，垂直画布预留 9:16。底图就绪后使用其自然比例。若底图失败，画布采用可用效果图的比例。两张图片都按 `object-fit: cover` 填满画布，比例不同的部分可能被裁掉。
