---
title: Loading 加载
description: 加载组件与自定义指令，在进行数据请求或进行耗时操作时提供明确的粗野主义蒙版加载状态。
---

# Loading 加载

提供包裹式的 `Loading` 组件和便捷的 `v-loading` 自定义指令，在耗时任务进行时锁定用户交互，显示加粗硬边框的加载标识和黄色底色文本。

## 预览

<ComponentPreview>
  <LoadingDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="loading" />

## 用法

### 声明式容器用法

包裹在需要展示加载遮罩的块级元素外部。通过 `loading` 属性控制加载状态的切换，并通过 `text` 属性自定义加载文案。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Loading } from 'brutx-ui-vue'

const loading = ref(false)
</script>

<template>
    <Button type="button" :aria-pressed="loading" @click="loading = !loading">
        切换加载状态
    </Button>
    <Loading :loading="loading" text="读取账户…">
        <div class="min-h-40 border-3 border-brutal p-4">
            <h4>账户明细</h4>
            <p>可用余额 ¥1,500</p>
        </div>
    </Loading>
</template>
```

### 自定义指令用法

在普通元素上挂载 `v-loading`，用 `loading-text` 提供提示。动态更新时使用 `:loading-text="提示变量"`。自定义文字也用作状态名称，省略时沿用当前语言的加载提示。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, vLoading } from 'brutx-ui-vue'

const loading = ref(false)
const orderAttributes = {
    role: 'region',
    'aria-label': '订单概览',
    'loading-text': '读取订单…',
} as const
</script>

<template>
    <Button type="button" :aria-pressed="loading" @click="loading = !loading">
        切换加载状态
    </Button>
    <div v-loading="loading" v-bind="orderAttributes" class="min-h-40 border-3 border-brutal p-4">
        <h4>订单概览</h4>
        <p>今日订单量 1,250</p>
        <p>发货率 98.5%</p>
    </div>
</template>
```

## API 参考

<span id="loading-组件"></span>

<ComponentApi name="loading" />
## 可访问性

- **交互范围**：普通 `Loading` 和 `v-loading` 隔离覆盖区域内的指针与键盘操作，其他区域可继续使用。`fullscreen` 隔离全页，`page` 提供正常文档流内的加载视图。业务层仍应为异步请求处理防重。
- **焦点恢复**：加载结束后，原控件仍可聚焦且焦点未移往其他操作时，焦点回到原控件。
- **宿主定位**：指令按需为宿主设置 `position: relative`，并在加载结束时恢复定位。
