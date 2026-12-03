---
"brutx-ui-vue": minor
---

完善 Switch 的实心滑钮、状态标签和原生表单交互。外框与硬阴影保持固定，支持自定义状态标签、可见 Label 命名、表单提交、必填校验与重置。

#### 破坏性变更 · Switch 初始状态和变体

**影响范围**  传入 `defaultChecked` 或 `shape` 的组件调用方，以及直接使用 `switchRootVariants` 或 `switchThumbVariants` 的组合与样式。

**变更原因**  Switch 统一使用 `defaultValue` 表达非受控初值，并由轨道的尺寸、边框和间距令牌推导滑钮尺寸与行程。

**迁移步骤**

升级前：

```vue
<script setup>
import { Switch } from 'brutx-ui-vue'
</script>

<template>
  <Switch default-checked shape="rocker" aria-label="接收通知" />
</template>
```

升级后：

```vue
<script setup>
import { Label, Switch } from 'brutx-ui-vue'
</script>

<template>
  <Label for="notifications">接收通知</Label>
  <Switch id="notifications" :default-value="true" />
</template>
```

原有 `v-model` 继续用于受控状态。若要参加原生表单提交，可在表单内给 Switch 设置 `name="notifications"`。开启时默认提交 `on`，可通过 `value` 自定义；设置 `required` 可参与必填校验。非受控开关重置到挂载时的初值。受控开关由应用在表单的 `reset` 处理器中更新绑定值。

自定义组合原来给两套变体分别选形态和尺寸：

```ts
import { switchRootVariants, switchThumbVariants } from 'brutx-ui-vue/switch'

const rootClass = switchRootVariants({ variant: 'primary', shape: 'rocker', size: 'sm' })
const thumbClass = switchThumbVariants({ shape: 'rocker', size: 'sm' })
```

升级后在根节点设置变体和尺寸，滑钮沿用根节点令牌：

```ts
import { switchRootVariants, switchThumbVariants } from 'brutx-ui-vue/switch'

const rootClass = switchRootVariants({ variant: 'primary', size: 'sm' })
const thumbClass = switchThumbVariants()
```

**自动迁移可行性**  可批量将 `default-checked` 改为 `default-value`，移除组件及根节点变体的 `shape`、滑钮函数的变体参数。可见标签、表单提交值和受控重置按业务确认。
