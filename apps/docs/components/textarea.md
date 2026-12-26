---
title: Textarea 文本域
description: 多行文本输入域，支持自适应高度或固定行高，硬边框外观。
---

# Textarea 文本域

新粗野主义风格多行文本输入框，支持变体、尺寸和 v-model。

## 预览

<ComponentPreview>
  <TextareaDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="textarea" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Textarea v-model="value" aria-label="留言" placeholder="输入留言" />
</template>
```

### 带标签

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Textarea, Label } from 'brutx-ui-vue'

const id = useId()
const bio = ref('')
</script>

<template>
    <div class="space-y-2">
        <Label :for="id" required>个人简介</Label>
        <Textarea :id="id" name="bio" v-model="bio" required placeholder="介绍一下自己" />
    </div>
</template>
```

`id`、`name` 和 `required` 会传给原生 `<textarea>`，因此可见标签、表单提交字段名和浏览器必填校验都直接关联到文本域。其他原生属性和 ARIA 属性也会传给文本域。

### 禁用状态

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <Textarea disabled aria-label="留言" placeholder="暂时无法编辑" />
</template>
```

### 只读状态

通过 `readonly` 属性设置只读文本域。只读状态下文本域不可编辑但可聚焦选择文本，光标样式为 `cursor-default`，不会降低透明度（区别于 `disabled`）。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const value = ref('只读内容，可选中复制')
</script>

<template>
    <Textarea v-model="value" readonly aria-label="留言" />
</template>
```

### 错误消息

通过 `variant="error"` 和 `errorMessage` 显示错误。错误提示通过 `role="alert"` 通知辅助技术。传入 `aria-describedby` 时，控件会先关联错误提示，再关联已有说明。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const value = ref('')
const invalid = computed(() => !value.value.trim())
</script>

<template>
    <Textarea
        v-model="value"
        aria-label="留言"
        :variant="invalid ? 'error' : 'default'"
        error-message="请输入留言"
        placeholder="输入留言"
    />
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 标准边框 |
| `error` | 危险色边框，主色聚焦阴影 |
| `success` | 成功色边框，辅助色聚焦阴影 |

通过 `variant` 属性设置不同的边框样式：

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Textarea variant="default" aria-label="默认" placeholder="默认" />
        <Textarea variant="error" aria-label="错误" placeholder="错误" />
        <Textarea variant="success" aria-label="成功" placeholder="成功" />
    </div>
</template>
```

## 尺寸

| 尺寸 | 内边距 | 字体大小 |
|------|--------|----------|
| `sm` | `px-3 py-2` | `text-sm` |
| `default` | `px-4 py-3` | `text-base` |
| `lg` | `px-5 py-4` | `text-lg` |

通过 `size` 属性设置不同的尺寸：

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Textarea size="sm" aria-label="小号" placeholder="小号" />
        <Textarea size="default" aria-label="标准" placeholder="标准" />
        <Textarea size="lg" aria-label="大号" placeholder="大号" />
    </div>
</template>
```

## 程序化控制

通过 `ref` 访问组件实例后可调用以下方法：

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Button, Textarea } from 'brutx-ui-vue'

const field = useTemplateRef<InstanceType<typeof Textarea>>('field')
</script>

<template>
    <div class="space-y-3">
        <Textarea ref="field" aria-label="留言" placeholder="点击按钮聚焦" />
        <Button type="button" @click="field?.focus()">聚焦文本域</Button>
    </div>
</template>
```

## API 参考

<span id="事件"></span>
<span id="方法-defineexpose"></span>

<ComponentApi name="textarea" />

## 可访问性

- **ARIA 属性**：支持 `aria-label`、`aria-labelledby`、`aria-describedby`、`aria-invalid`、`aria-required` 属性，便于辅助技术（如屏幕阅读器）正确朗读

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const bio = ref('')
</script>

<template>
    <Textarea v-model="bio" aria-label="个人简介" required :aria-invalid="false" placeholder="介绍一下自己" />
</template>
```

## 样式定制

Textarea 默认设置了 `resize-none`。如需允许调整大小，可通过自定义 class 覆盖：

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <Textarea class="resize-y" aria-label="留言" placeholder="可上下拖动调整高度" />
</template>
```
