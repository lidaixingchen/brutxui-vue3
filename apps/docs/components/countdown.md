---
title: Countdown 倒计时
description: 基于绝对时间戳差值的倒计时组件，支持稳定的 SSR 首帧、格式化、毫秒刷新、后台休眠自校准与读屏到期播报。
---

# Countdown 倒计时

传入目标时间点，`Countdown` 用它与当前时钟的差计算剩余时间。页面重新获得焦点或恢复可见时会重新计算。数字按可用宽度排版，狭窄时优先在时间单位之间换行。

## 预览

<ComponentPreview>
  <CountdownDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="countdown" />

## 用法

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 24 * 60 * 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Countdown title="剩余时间" :value="deadline" />
        <Countdown
            title="预售截止"
            :value="deadline"
            format="DD [天] HH [时] mm [分] ss [秒]"
            variant="card"
        />
    </div>
</template>
```

### SSR 首帧与自定义内容

服务端渲染和水合首帧共用 `placeholder`，默认是 `-`。挂载前 `isReady` 为 `false`，`remaining` 为 0，`isFinished` 为 `false`。挂载后才会读取时钟。无效或空目标继续显示占位内容。

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <Countdown title="准备时间" :value="deadline" placeholder="--:--" format="mm:ss">
        <template #default="{ formatted, isReady }">
            <span>{{ isReady ? formatted : '准备中' }}</span>
        </template>
    </Countdown>
</template>
```

### 毫秒级刷新与格式化转义

显示整秒时，剩余 1 毫秒仍显示 `00:00:01`，到期才显示 `00:00:00`。插槽的 `remaining` 和 `change` 事件始终提供实际剩余毫秒数。单独调用 `formatCountdown` 时，秒数按完整秒计算。

`S`、`SS`、`SSS` 分别显示一至三位小数，计时器约每秒刷新 30 次。将文字放在方括号内，例如 `ss [SSS]` 中的 `SSS` 会原样显示。

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <Countdown title="曝光时间" :value="deadline" format="mm:ss.SSS" variant="card" />
</template>
```

### 到期回调

每轮倒计时到期时触发一次 `finish`。设置新的未来时间点开始下一轮。下例通过 `change` 更新进度。

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown, Progress } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 5 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

const remaining = ref(DURATION_MS)
const finished = ref(false)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-3">
        <Countdown
            title="印刷准备"
            :value="deadline"
            format="mm:ss"
            @change="remaining = $event"
            @finish="finished = true"
        />
        <Progress
            aria-label="准备进度"
            :max="DURATION_MS"
            :model-value="DURATION_MS - remaining"
        />
        <p v-if="finished">可以开始印刷</p>
    </div>
</template>
```

## 变体

`default` 适合放入已有面板。`card` 使用主题粗边框和硬阴影，`bordered` 只保留边框，`subtle` 使用浅色背景强调倒计时。

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Countdown title="默认" :value="deadline" format="mm:ss" variant="default" />
        <Countdown title="卡片" :value="deadline" format="mm:ss" variant="card" />
        <Countdown title="描边" :value="deadline" format="mm:ss" variant="bordered" />
        <Countdown title="浅色" :value="deadline" format="mm:ss" variant="subtle" />
    </div>
</template>
```

## 尺寸

`size` 控制标题与数字的预设字号。在窄栏中，数字会缩到正文字号再按时间单位换行。

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const DURATION_MS = 60 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)

onMounted(() => {
    deadline.value = Date.now() + DURATION_MS
})
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Countdown title="小型" :value="deadline" format="mm:ss" size="sm" variant="card" />
        <Countdown title="标准" :value="deadline" format="mm:ss" size="default" variant="card" />
        <Countdown title="大型" :value="deadline" format="mm:ss" size="lg" variant="card" />
    </div>
</template>
```

## 导出类型

组件导出了变体函数与格式化解析工具函数：

```ts
import type {
    CountdownProps,
    CountdownValue,
    CountdownEmits,
    CountdownVariantProps,
} from 'brutx-ui-vue'
import {
    countdownVariants,
    parseCountdownTarget,
    formatCountdown,
} from 'brutx-ui-vue'
```

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="countdown" />

## 可访问性

- 计时区域使用 `role="timer"` 和 `aria-live="off"`，到期时独立的 `status` 区域更新一次。
- 为多个计时器提供不同的标题。需要开始或重置时，请在计时区域旁使用带有操作名称的按钮。
