---
"brutx-ui-vue": patch
---

修复数值输入框在原生表单重置后立即失焦时回写错误数值的问题。

#### 破坏性变更 · NumberInput 的空值

**影响范围**  绑定 NumberInput 的 `v-model`、处理 `update:modelValue`，或为清空值编写校验与序列化的调用方。

**变更原因**  清空后按 Enter 或失焦提交时使用明确的 `null` 表达空值，使显示值和原生提交值一致。非受控字段在表单重置时恢复到初始值，受控字段回到当前父组件值。

**迁移步骤**

升级前，公开更新事件的参数类型为 `number`，使用数值绑定的页面可能这样写：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { NumberInput } from 'brutx-ui-vue'

const quantity = ref(1)

function updateQuantity(value: number) {
  quantity.value = value
}
</script>

<template>
  <NumberInput :model-value="quantity" @update:modelValue="updateQuantity" />
</template>
```

升级后，让绑定与事件处理器接收 `number | null`。表单中需要保留空值时按下例保存 `null`，提交给业务接口时按接口约定映射：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { NumberInput } from 'brutx-ui-vue'

const quantity = ref<number | null>(1)

function updateQuantity(value: number | null) {
  quantity.value = value
}
</script>

<template>
  <NumberInput :model-value="quantity" @update:modelValue="updateQuantity" />
</template>
```

空值的原生表单字段值为空字符串，设置 `required` 时清空会导致必填校验失败。

**自动迁移可行性**  可以批量扩大组件绑定与事件参数的类型。数值运算、必填判断和提交序列化需确认业务对空值的处理。
