---
title: Counter 数字滚动
description: 基于 requestAnimationFrame 的数字滚动动画组件，支持缓动函数、前后缀、千位分隔符，适合展示统计数字。
---

# Counter 数字滚动

用 `Counter` 表现数量从起点到目标的变化。默认在挂载后播放，开启减少动态效果时直接显示目标值。数字随可用宽度调整，长读数可按分组换行。

## 预览

<ComponentPreview>
  <CounterDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="counter" />

## 用法

```vue
<script setup lang="ts">
import { Counter } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Counter title="海报印量" :from="8600" :to="12800" card size="lg" />
        <Counter title="交付率" :to="99.9" :decimals="1" suffix="%" />
    </div>
</template>
```

### 自定义组件前缀/后缀

传入组件可替换文本前缀或后缀。设置 `animate-prefix` 或 `animate-suffix` 为 `false` 时，对应位置显示文本。用标题说明图标代表的单位。

```vue
<script setup lang="ts">
import { Counter } from 'brutx-ui-vue'
import { DollarSign, Percent } from '@lucide/vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Counter title="销售额（美元）" prefix="$" :to="12800" :prefix-component="DollarSign" />
        <Counter title="完成率" :to="98" suffix="%" :suffix-component="Percent" />
    </div>
</template>
```

## 变体

`variant` 控制文字颜色。`primary`、`accent`、`success` 和 `danger` 将主题色与前景色混合。搭配自定义背景时，请检查实际对比度。

```vue
<script setup lang="ts">
import { Counter } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap gap-4">
        <Counter :to="128" />
        <Counter :to="128" variant="primary" />
        <Counter :to="128" variant="accent" />
        <Counter :to="128" variant="success" />
        <Counter :to="128" variant="danger" />
    </div>
</template>
```

## 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小字号 |
| `md` | 默认字号 |
| `lg` | 大字号 |
| `xl` | 超大字号 |

## 程序化控制

设为 `:auto-start="false"` 后，读数停在 `from`。调用 `play()` 从起点开始播放，`stop()` 停在当前读数。再次调用 `play()` 会从起点重播。到达目标值时触发 `complete`，手动停止时保留当前值。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Counter } from 'brutx-ui-vue'

const counter = ref<InstanceType<typeof Counter>>()
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Counter ref="counter" title="已印张数" :to="500" :auto-start="false" />
        <div class="flex flex-wrap gap-3">
            <Button @click="counter?.play()">从头播放</Button>
            <Button variant="outline" @click="counter?.stop()">停止</Button>
        </div>
    </div>
</template>
```


## API 参考

<span id="暴露的-api"></span>
<span id="事件"></span>

<ComponentApi name="counter" />

## 可访问性

- 动画期间读屏用户可以获取目标读数。停止或完成后，读数区域提供当前值。
- 动作按钮应说明是停止还是从头重播。即使用户开启减少动态效果，也保留完成提示。
