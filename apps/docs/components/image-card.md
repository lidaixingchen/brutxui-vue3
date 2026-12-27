---
title: ImageCard 图像卡片
description: 拍立得相框式图像卡片，实体粗黑边框与硬投影承载实体感，内置宽高比锁定与高对比标签底栏。
---

# ImageCard 图像卡片

用粗边框和硬阴影装裱图片，底栏可展示标题、描述或自定义图注。加载图片时保留画框比例，图片失效时图注仍可阅读。

## 预览

<ComponentPreview>
  <ImageCardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="image-card" />

## 用法

### 基础用法

默认画框比例为 4∶3。`title` 用于简短标题，`description` 用于补充背景。示例中的插图位于文档项目的 `apps/docs/public/gallery/`，可以复制到应用的 `public/gallery/` 或换成自己的图片。

```vue
<script setup lang="ts">
import { ImageCard } from 'brutx-ui-vue/image-card'
</script>

<template>
    <ImageCard
        class="max-w-xs"
        src="/gallery/tram.webp"
        alt="黄色电车驶向远处的海港"
        title="海边电车"
        description="沿坡道往下，终点是港口。"
    />
</template>
```

### 宽高比与底栏色族

`aspect` 可选 `4/3`、`video`（16∶9）或 `square`（1∶1）。图片会居中裁切以填满画框。`accent` 同时设置底栏的背景色和前景色。

```vue
<script setup lang="ts">
import { ImageCard } from 'brutx-ui-vue/image-card'
</script>

<template>
    <ImageCard
        class="max-w-xs"
        src="/gallery/lighthouse.webp"
        alt="海浪拍打红白灯塔下的礁石"
        aspect="square"
        accent="success"
        title="海角灯塔"
    />
</template>
```

### 自定义底栏插槽

默认插槽接管整个底栏。可以在窄屏下换行排列多项信息，也可以按需显示图注。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { ImageCard } from 'brutx-ui-vue/image-card'

const showCaption = ref(true)
</script>

<template>
    <div class="grid max-w-xs gap-4">
        <ImageCard
            src="/gallery/camp.webp"
            alt="弯月下，橙色帐篷立在湖边"
            accent="accent"
        >
            <template v-if="showCaption" #default>
                <div class="flex flex-wrap justify-between gap-2 font-mono text-sm font-bold">
                    <span>山湖营地</span>
                    <span>夜景系列</span>
                </div>
            </template>
        </ImageCard>
        <Button type="button" variant="outline" size="sm" class="justify-self-start" @click="showCaption = !showCaption">
            {{ showCaption ? '隐藏图注' : '显示图注' }}
        </Button>
    </div>
</template>
```

## API 参考

<ComponentApi name="image-card" />

::: tip 纯图片相框
标题、描述和默认插槽都没有内容时，卡片只展示图片，底栏与分隔线一同收起。
:::

## 可访问性

- 给信息性图片填写能描述画面的 `alt`。加载失败时，辅助技术仍可读取图片说明和失败状态。纯装饰图片使用空的 `alt`，图注仍然可读。
- `figure` 和 `figcaption` 将图片与图注关联。卡片用于展示，悬停时上浮。需要打开详情时，在图注中提供明确的链接或按钮。
