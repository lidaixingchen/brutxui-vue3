---
title: Button 按钮
description: 新粗野主义风格的按钮组件，提供9种颜色变体、加载动画与键盘导航。
---

# Button 按钮

新粗野主义风格的按钮组件，支持 9 种变体、4 种尺寸 + icon 模式、加载状态和 `asChild` 组合支持。

## 预览

<ComponentPreview>
  <ButtonDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="button" />

## 用法

```vue
<script setup>
import { Button } from 'brutx-ui-vue'
</script>

<template>
    <Button variant="primary" size="default">
        点击试试
    </Button>
</template>
```

### 加载状态

```vue
<script setup>
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue'

const isLoading = ref(false)
const demoDelayMs = 2000

async function handleSubmit() {
    isLoading.value = true
    await new Promise(resolve => setTimeout(resolve, demoDelayMs))
    isLoading.value = false
}
</script>

<template>
    <Button variant="primary" :loading="isLoading" @click="handleSubmit">
        保存更改
    </Button>
</template>
```

### 禁用状态

```vue
<script setup>
import { Button } from 'brutx-ui-vue'
</script>

<template>
    <Button variant="primary" disabled>
        已禁用
    </Button>
</template>
```

### 提交按钮与等待文本

显式插槽内容优先。要在提交期间显示 `pendingText`，请让默认插槽只在空闲时渲染。

```vue
<script setup>
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue'

const isLoading = ref(false)
const demoDelayMs = 2000

async function handleSubmit() {
    isLoading.value = true
    await new Promise(resolve => setTimeout(resolve, demoDelayMs))
    isLoading.value = false
}
</script>

<template>
    <form @submit.prevent="handleSubmit">
        <Button type="submit" variant="primary" :loading="isLoading" pending-text="保存中...">
            <template v-if="!isLoading">保存</template>
        </Button>
    </form>
</template>
```

当 `type="submit"` 且 `loading` 为真，默认插槽为空时，按钮显示 `pendingText`。省略该属性时使用语言包中的 `submitButton.submitting`。预览中的三个按钮依次演示默认文案、自定义等待文案和始终保留的插槽文案。

### asChild

使用 `asChild` 将按钮样式渲染到自定义元素上（例如路由链接）：

```vue
<script setup>
import { Button } from 'brutx-ui-vue'
import { RouterLink } from 'vue-router'
</script>

<template>
    <Button as-child>
        <RouterLink to="/about">关于</RouterLink>
    </Button>
</template>
```

### 故障效果

`Button` 内置 `effect="glitch"`，可直接启用故障撕裂动画。

默认 `effect="none"` 不创建特效媒体监听、定时器或文本同步；`glitch-trigger="autoplay"` 和实例 `play()` 都受 effect 开关约束。设置为 `glitch` 后，禁用、loading 和减少动态效果会停止播放。KeepAlive 停用及卸载会释放资源，重新激活时读取当前系统偏好并按配置恢复。

```vue
<template>
    <Button
        effect="glitch"
        variant="primary"
        glitch-trigger="click"
        glitch-speed="fast"
        glitch-direction="both"
        data-text="GLITCH"
    >
        GLITCH
    </Button>
</template>
```

> 提示：若直接使用导出的 `buttonVariants({ effect: 'glitch' })` 构建 glitch 按钮，需显式传入 `glitchSpeed` 与 `glitchDirection`（`medium`/`horizontal` 默认值由 `<Button>` 组件提供，原始工具函数不注入默认 glitch 类）。

## 变体

| 变体 | 说明 |
| ---- | ---- |
| `default` | 背景色，硬阴影 |
| `primary` | Primary（珊瑚色）背景 |
| `secondary` | Secondary（薄荷青）背景 |
| `accent` | Accent（黄色）背景 |
| `danger` | Destructive（红色）背景，白色文字 |
| `success` | Success（绿色）背景 |
| `outline` | 透明背景，悬停时反转 |
| `ghost` | 无边框和阴影，柔和悬停效果 |
| `link` | 无边框和阴影，悬停时显示下划线 |

```vue
<template>
    <Button variant="primary">Primary 变体</Button>
</template>
```

## 装饰形态

`flair` 与色系变体正交可组合，提供三种机械质感装饰形态：

| 形态 | 说明 |
| ---- | ---- |
| `none` | 默认，不输出任何额外装饰类 |
| `stacked` | 多层彩虹硬投影，按压时同源位移（1.5x 盖影） |
| `hazard` | 外围警戒斜纹，中央黄色底板配黑字，悬停时保持文字对比 |
| `ticket` | 票据撕口——左右中缝半圆缺口 |

```vue
<template>
    <Button variant="primary" flair="stacked">多层投影</Button>
    <Button variant="accent" flair="hazard">警戒斜纹</Button>
    <Button variant="default" flair="ticket">票据撕口</Button>
</template>
```

## 尺寸

文字按钮允许换行，高度随内容增长。`default`、`lg` 和 `xl` 在窄容器中会缩小左右内边距。方形图标按钮使用 `icon`。需要紧凑的文字按钮时，可用 `min-h-8` 等类调整最小高度。如需固定高度，请同时设置 `min-h-0` 与目标高度，并确认文案放得下。

| 尺寸 | 高度规则 | 内边距 | 字体大小 |
| ---- | ---- | ------ | -------- |
| `sm` | `min-h-9` | `px-3 py-1` | `text-sm` |
| `default` | `min-h-11` | `px-2` 至 `px-5`，`py-1.5` | `text-base` |
| `lg` | `min-h-14` | `px-2` 至 `px-8`，`py-2.5` | `text-lg` |
| `xl` | `min-h-16` | `px-2` 至 `px-10`，`py-3.5` | `text-xl` |
| `icon` | `h-11 w-11` | `p-0` | — |

## API 参考

<ComponentApi name="button" />

## 可访问性

- 原生按钮支持空格键和回车键激活。`asChild` 沿用子元素的键盘行为，链接可按回车键打开。
- 禁用时，原生按钮设置 `disabled`，`asChild` 根元素设置 `aria-disabled="true"`。加载时会设置 `aria-busy="true"`。
- 键盘聚焦时显示焦点环。纯图标按钮需提供可访问名称，例如 `aria-label="保存"`。
