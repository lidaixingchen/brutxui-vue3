---
title: Countdown 倒计时
description: 基于绝对时间戳差值的倒计时组件，支持稳定的 SSR 首帧、格式化、毫秒刷新、后台休眠自校准与读屏到期播报。
---

# Countdown 倒计时

精准倒计时组件，核心调度基于系统绝对时间戳差值计算。当浏览器标签页从后台休眠唤醒时自适应校准，杜绝累积定时器漂移，并内置读屏高频降噪与到期通知。为保证 SSR 水合首帧一致，服务端和客户端初次渲染显示占位文本；读取浏览器时钟并启动计时从挂载后开始。

## 预览

<ComponentPreview>
  <CountdownDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="countdown" />

## 用法

```vue
<script setup>
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const ONE_DAY_MS = 24 * 60 * 60 * 1000
const targetTime = ref<number | null>(null)

onMounted(() => {
    targetTime.value = Date.now() + ONE_DAY_MS
})
</script>

<template>
    <!-- 基础倒计时 -->
    <Countdown title="剩余时间" :value="targetTime" />

    <!-- 自定义时间格式与卡片变体 -->
    <Countdown
        title="活动截止"
        :value="targetTime"
        format="DD [天] HH [时] mm [分] ss [秒]"
        variant="card"
    />
</template>
```

### SSR 首帧与自定义内容

SSR 和水合期间，组件会先显示 `placeholder`（默认 `-`），挂载后才按 `value` 目标时间计算剩余时间。默认插槽的 `formatted` 在准备完成前也是占位文本；这时 `remaining` 为 `0`、`isFinished` 为 `false`。`isReady` 会在挂载并完成首次计算后变为 `true`，此时 `remaining` 和 `isFinished` 才对应当前目标。

```vue
<Countdown :value="targetTime">
    <template #default="{ formatted, isReady }">
        {{ isReady ? formatted : '正在准备倒计时' }}
    </template>
</Countdown>
```

### 毫秒级刷新与格式化转义

当 `format` 包含秒标记（`s` 或 `ss`）且显示精度为整秒时，剩余时间向上取整到秒。例如，还剩 1 毫秒时，默认格式显示 `00:00:01`，到期时显示 `00:00:00`。默认插槽的 `remaining` 和 `change` 事件仍提供实际剩余毫秒数。

毫秒标记 `S`、`SS`、`SSS` 会启用约 30 帧每秒的刷新频率。用方括号 `[...]` 包裹的字符作为普通文本显示，例如 `ss [SSS]` 仍按整秒显示。

```vue
<script setup>
import { onMounted, ref } from 'vue'

const ONE_MINUTE_MS = 60 * 1000
const targetTime = ref<number | null>(null)

onMounted(() => {
    targetTime.value = Date.now() + ONE_MINUTE_MS
})
</script>

<template>
    <Countdown
        title="秒杀倒计时"
        :value="targetTime"
        format="mm:ss.SSS"
        variant="card"
    />
</template>
```

### 到期回调

通过 `@finish` 监听目标时间到期，通过 `@change` 获取计时刷新时的剩余毫秒数。

```vue
<script setup>
import { onMounted, ref } from 'vue'
import { Countdown } from 'brutx-ui-vue'

const FIVE_SECONDS_MS = 5 * 1000
const targetTime = ref<number | null>(null)

onMounted(() => {
    targetTime.value = Date.now() + FIVE_SECONDS_MS
})

function onFinish() {
    console.log('倒计时结束！')
}

function onChange(remainingMs: number) {
    console.log('剩余毫秒:', remainingMs)
}
</script>

<template>
    <Countdown
        :value="targetTime"
        @finish="onFinish"
        @change="onChange"
    />
</template>
```

## 变体

| 变体 | 说明 |
| ---- | ---- |
| `default` | 默认变体，轻量内联排版，无额外背景与边框 |
| `card` | 粗野主义卡片，3px 黑色硬边框、硬阴影、内边距与圆角 |
| `bordered` | 粗黑硬边框卡片，无投影 |
| `subtle` | 浅色高亮背景卡片，带粗黑边框与硬阴影 |

```vue
<template>
    <Countdown title="Default" :value="targetTime" variant="default" />
    <Countdown title="Card" :value="targetTime" variant="card" />
    <Countdown title="Bordered" :value="targetTime" variant="bordered" />
    <Countdown title="Subtle" :value="targetTime" variant="subtle" />
</template>
```

## 尺寸

| 尺寸 | 标题字号 | 数值字号 |
| ---- | -------- | -------- |
| `sm` | `text-xs` | `text-2xl` |
| `default` | `text-sm` | `text-3xl sm:text-4xl` |
| `lg` | `text-base` | `text-4xl sm:text-5xl` |

```vue
<template>
    <Countdown title="小型" :value="targetTime" size="sm" variant="card" />
    <Countdown title="标准" :value="targetTime" size="default" variant="card" />
    <Countdown title="大型" :value="targetTime" size="lg" variant="card" />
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

- **键盘操作**：时序展示类组件，不捕获键盘输入；嵌套在交互区块中时，焦点遵循 DOM 正常流转。
- **ARIA 属性**：高频走字期间保持 `aria-live` 静默，防止屏幕阅读器频繁读秒骚扰用户；倒计时到达零值时通过 `aria-live="polite"` 触发一次性完成语音通知。
- **焦点管理**：无内部模态或焦点锁定，不干预辅助技术正常光标导航。
- **数字排版**：使用等宽数字（`font-mono`）减少更新时的宽度变化。剩余时间依据当前时钟计算，计时调度在挂载后启动；自定义默认插槽可用 `isReady` 区分占位首帧与已计算状态。
