---
title: Descriptions 描述列表
description: 以键值对形式展示只读信息，常见于详情页。
---

# Descriptions 描述列表

用 `Descriptions` 展示一组名称和值，例如印刷订单里的纸张、数量和交货方式。每个 `DescriptionsItem` 对应一项。

## 预览

<ComponentPreview>
  <DescriptionsDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="descriptions" />

## 用法

`column` 设置每行最多排几列。试着收窄容器，列表会自动减列。单项空间不足时，标签移到值的上方。

```vue
<script setup lang="ts">
import { Descriptions, DescriptionsItem } from 'brutx-ui-vue'
</script>

<template>
    <Descriptions title="交付信息" :column="2">
        <DescriptionsItem label="收件人" label-width="6em">小林</DescriptionsItem>
        <DescriptionsItem label="邮箱">lin@example.com</DescriptionsItem>
        <DescriptionsItem label="取件地点" :span="2">北区印刷室，二楼服务台</DescriptionsItem>
    </Descriptions>
</template>
```

### 带边框

开启 `border` 后可以用 `stamp` 插槽在列表上方展示状态。`span` 指定占用的列数。某项需要的宽度超出容器时，它会独占一行，同一行里的剩余空间按各项的跨度分配。

```vue
<script setup lang="ts">
import { Badge, Descriptions, DescriptionsItem } from 'brutx-ui-vue'
</script>

<template>
    <Descriptions title="印刷订单" border :column="2">
        <template #stamp>
            <Badge variant="success">已校对</Badge>
        </template>
        <DescriptionsItem label="订单号">BX-2077</DescriptionsItem>
        <DescriptionsItem label="数量">50 张</DescriptionsItem>
        <DescriptionsItem label="装订说明" :span="2">按图案分组，平放包装。</DescriptionsItem>
    </Descriptions>
</template>
```

### 垂直方向

`direction="vertical"` 让标签始终在值的上方。横向排列时，可用 `label-width` 设置首选宽度，数字按像素处理，字符串可用 `em` 等 CSS 单位。标签最多占横排宽度的一半。

```vue
<script setup lang="ts">
import { Descriptions, DescriptionsItem } from 'brutx-ui-vue'
</script>

<template>
    <Descriptions title="纸张规格" direction="vertical" border>
        <DescriptionsItem label="纸张">米白色卡纸</DescriptionsItem>
        <DescriptionsItem label="尺寸">A3</DescriptionsItem>
        <DescriptionsItem label="克重">200 g/m²</DescriptionsItem>
    </Descriptions>
</template>
```

### 不同尺寸

```vue
<script setup lang="ts">
import { Descriptions, DescriptionsItem } from 'brutx-ui-vue'

const sizes = ['sm', 'default', 'lg'] as const
</script>

<template>
    <div class="space-y-4">
        <Descriptions v-for="size in sizes" :key="size" :size="size" border :column="1">
            <DescriptionsItem :label="size">海边电车 · 限量版</DescriptionsItem>
        </Descriptions>
    </div>
</template>
```

## 子组件

| 组件 | 说明 |
| --- | --- |
| `Descriptions` | 根容器组件 |
| `DescriptionsItem` | 单个描述项（标签 + 内容） |

## API 参考

<span id="descriptions"></span>
<span id="descriptionsitem"></span>
<span id="插槽"></span>
<span id="descriptions-1"></span>
<span id="descriptionsitem-1"></span>

<ComponentApi name="descriptions" />

## 可访问性

每项使用 `dt` 表示名称、`dd` 表示对应的值，按源码顺序放在 `dl` 中。可在值里加入链接或按钮，按 `Tab` 会依次访问这些操作。

默认标题使用 `h3`。页面标题层级不同时，可在 `title` 插槽中使用合适的标题元素。
