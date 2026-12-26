---
title: Stepper 步骤条
description: 多步骤进度指示组件，支持水平与垂直方向，完成/激活/未开始三种状态，可点击跳转，适合多步表单与向导流程。
---

# Stepper 步骤条

可视化的多步流程引导组件，完成步骤带勾选图标，激活步骤高亮放大，粗边框圆形节点与连接线尽显新粗野主义质感。

## 预览

<ComponentPreview>
  <StepperDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="stepper" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Stepper, type StepperStep } from 'brutx-ui-vue'

const steps: StepperStep[] = [
    { id: 1, title: '账户', description: '填写资料' },
    { id: 2, title: '安全', description: '设置密码' },
    { id: 3, title: '完成', description: '确认信息' },
]
const current = ref(0)
</script>

<template>
    <Stepper v-model="current" :steps="steps" orientation="horizontal" />
    <Stepper v-model="current" :steps="steps" orientation="vertical">
        <template #step-1><p>填写账户资料。</p></template>
        <template #step-2><p>设置登录选项。</p></template>
    </Stepper>
    <div class="flex flex-wrap gap-3">
        <Button type="button" :disabled="current === 0" @click="current--">上一步</Button>
        <Button type="button" :disabled="current === steps.length - 1" @click="current++">下一步</Button>
    </div>
</template>
```

### 不可点击

设置 `clickable` 为 `false` 可禁用步骤点的点击跳转，仅作展示用。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Stepper, type StepperStep } from 'brutx-ui-vue'

const steps: StepperStep[] = [
    { id: 1, title: '账户', description: '填写资料' },
    { id: 2, title: '安全', description: '设置密码' },
    { id: 3, title: '完成', description: '确认信息' },
]
const current = ref(0)
</script>

<template>
    <Stepper :model-value="current" :steps="steps" :clickable="false" />
</template>
```

## 变体

通过 `variant` 属性控制激活步骤的颜色。

| 变体 | 说明 |
|------|------|
| `default` | 默认背景色（`bg-brutal-bg`） |
| `primary` | 主色（珊瑚红）背景 |
| `accent` | 强调色（黄色）背景 |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Stepper, type StepperStep } from 'brutx-ui-vue'

const steps: StepperStep[] = [
    { id: 1, title: '账户', description: '填写资料' },
    { id: 2, title: '安全', description: '设置密码' },
    { id: 3, title: '完成', description: '确认信息' },
]
const current = ref(0)
</script>

<template>
    <Stepper v-model="current" :steps="steps" variant="accent" />
</template>
```

## 尺寸

通过 `size` 属性控制步骤点尺寸。

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸节点 |
| `default` | 默认尺寸节点 |
| `lg` | 大尺寸节点 |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Stepper, type StepperStep } from 'brutx-ui-vue'

const steps: StepperStep[] = [
    { id: 1, title: '账户', description: '填写资料' },
    { id: 2, title: '安全', description: '设置密码' },
    { id: 3, title: '完成', description: '确认信息' },
]
const current = ref(0)
</script>

<template>
    <Stepper v-model="current" :steps="steps" size="lg" />
</template>
```

## 数据类型

```ts
interface StepperStep {
    id: string | number   // 唯一标识（垂直插槽名为 step-{id}）
    title: string         // 步骤标题
    description?: string  // 可选副标题
}
```

## 导出类型

```ts
import type { StepperStep } from 'brutx-ui-vue'
```

## API 参考

<span id="事件"></span>

<ComponentApi name="stepper" />

## 插槽

垂直模式下，每个步骤在激活时可通过 `#step-{id}` 插槽注入内容区域：

```html
<Stepper v-model="current" :steps="steps" orientation="vertical">
    <template #step-1>
        <!-- 第一步激活时展示的内容 -->
    </template>
</Stepper>
```

## 可访问性

- 按 `Tab` 聚焦步骤按钮。水平布局下，`←` 和 `→` 按屏幕上的左右位置移动焦点，因此从右到左排列时，按 `←` 聚焦下一步。垂直布局使用 `↑` 和 `↓`。嵌套的步骤条各自独立导航。
- 按 `Home` 或 `End` 聚焦首步或末步，按 `Enter` 或 `Space` 激活聚焦的步骤。
- 水平空间不足时，可横向滚动查看步骤。切换步骤或移动焦点时，目标步骤会滚入可见区域。设置 `:clickable="false"` 后，仍可用 `Tab` 聚焦可滚动的步骤条，再用方向键滚动。

### 节点状态说明

| 状态 | 样式 | 条件 |
|------|------|------|
| `completed` | 绿色背景 + ✓ 图标 | 索引 < 当前步骤 |
| `active` | 变体背景色 + 大阴影 | 索引 = 当前步骤 |
| `upcoming` | 默认背景色 + 半透明 | 索引 > 当前步骤 |

## 方法（defineExpose）
实例方法和只读状态见上方 API 参考。通过 `ref` 调用实例方法：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Stepper, type StepperStep } from 'brutx-ui-vue'

const steps: StepperStep[] = [
    { id: 1, title: '账户', description: '填写资料' },
    { id: 2, title: '安全', description: '设置密码' },
    { id: 3, title: '完成', description: '确认信息' },
]
const current = ref(0)
const stepper = ref<InstanceType<typeof Stepper>>()
</script>

<template>
    <Stepper ref="stepper" v-model="current" :steps="steps" />
    <div class="flex flex-wrap gap-3">
        <Button type="button" :disabled="stepper?.isFirstStep" @click="stepper?.previousStep()">上一步</Button>
        <Button type="button" :disabled="stepper?.isLastStep" @click="stepper?.nextStep()">下一步</Button>
    </div>
</template>
```
