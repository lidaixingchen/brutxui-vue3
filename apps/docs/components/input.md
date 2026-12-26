---
title: Input 输入框
description: 单行文本输入框，带新粗野主义高亮外边框和自定义占位符。
---

# Input 输入框

新粗野主义风格的文本输入框，支持变体、尺寸和 v-model 双向绑定。

## 预览

<ComponentPreview>
  <InputDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="input" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" aria-label="姓名" placeholder="输入姓名" />
</template>
```

### 搭配 Label

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Input, Label } from 'brutx-ui-vue'

const id = useId()
const email = ref('')
</script>

<template>
    <div class="space-y-2">
        <Label :for="id" required>电子邮箱</Label>
        <Input :id="id" name="email" v-model="email" type="email" required placeholder="you@example.com" />
    </div>
</template>
```

`id`、`name` 和 `required` 会传给原生 `<input>`：`id` 用于关联可见标签，`name` 用作表单提交字段名，`required` 启用浏览器原生必填校验。其他原生属性和 ARIA 属性也会落到输入控件。

### 禁用状态

```vue
<script setup lang="ts">
import { Input } from 'brutx-ui-vue'
</script>

<template>
    <Input disabled aria-label="姓名" placeholder="暂时无法编辑" />
</template>
```

### 只读状态

通过 `readonly` 属性设置只读输入框。只读状态下输入框不可编辑但可聚焦选择文本，光标样式为 `cursor-default`，不会降低透明度（区别于 `disabled`）。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('只读内容，可选中复制')
</script>

<template>
    <Input v-model="value" readonly aria-label="姓名" />
</template>
```

### 错误消息

通过 `variant="error"` 和 `errorMessage` 显示错误。错误提示通过 `role="alert"` 通知辅助技术。传入 `aria-describedby` 时，控件会先关联错误提示，再关联已有说明。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('alex@')
const invalid = ref(true)

function checkEmail(event: Event) {
    if (event.currentTarget instanceof HTMLInputElement) {
        invalid.value = !event.currentTarget.validity.valid
    }
}
</script>

<template>
    <Input
        v-model="value"
        type="email"
        required
        @input="checkEmail"
        aria-label="电子邮箱"
        :variant="invalid ? 'error' : 'default'"
        error-message="请输入有效的邮箱地址"
        placeholder="you@example.com"
    />
</template>
```

### 可清除

设置 `clearable` 后，可编辑的输入框有值时，悬停或聚焦即可看到清除按钮。按 `Tab` 可移到按钮，按 `Enter` 可清空内容并回到输入框。搜索框也使用这个按钮，清空时会同步更新 `v-model` 并触发 `clear` 事件。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('清除这段内容')
</script>

<template>
    <Input v-model="value" type="search" clearable aria-label="搜索内容" />
</template>
```

### 密码切换

设置 `show-password` 属性后，密码输入框会显示可见性切换按钮。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" type="password" show-password autocomplete="new-password" aria-label="密码" placeholder="输入密码" />
</template>
```

### 字数统计

同时设置 `show-word-limit` 和 `maxlength` 属性后，会显示字数统计。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const limit = 100
const value = ref('')
</script>

<template>
    <Input v-model="value" :maxlength="limit" show-word-limit aria-label="摘要" :placeholder="`最多 ${limit} 个字符`" />
</template>
```

### 图标与前后缀

使用 `prefixIcon`、`suffixIcon` 和 `prepend`、`append` 插槽添加装饰。前后缀跟随输入框的阅读方向。在从右向左的页面上，可为网址设置 `dir="ltr"`，让协议、站点名和域名后缀按网址顺序排列。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'
import { Search } from '@lucide/vue'

const url = ref('brutx-ui')
</script>

<template>
    <div class="space-y-4">
        <Input :prefix-icon="Search" aria-label="搜索项目" placeholder="关键词" />
        <Input v-model="url" dir="ltr" aria-label="站点名称">
            <template #prepend>https://</template>
            <template #append>.com</template>
        </Input>
    </div>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 标准边框，悬浮上浮 + 盖影按压，聚焦时阴影放大 |
| `error` | 错误边框，聚焦时使用 Primary 阴影 |
| `success` | 成功边框，聚焦时使用 Secondary 阴影 |
| `inset` | 冲压凹槽：静态内嵌形态（内嵌阴影），刻意无悬浮/按压/聚焦上浮反馈——凹槽的物理语义是「沉入外壳」 |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" variant="inset" aria-label="姓名" placeholder="冲压凹槽形态" />
</template>
```

## 尺寸

| 尺寸 | 高度 | 内边距 | 字体大小 |
|------|------|--------|----------|
| `sm` | `h-9` | `px-3 py-1` | `text-sm` |
| `default` | `h-11` | `px-4 py-2` | `text-base` |
| `lg` | `h-14` | `px-5 py-3` | `text-lg` |

## API 参考

<span id="事件"></span>
<span id="插槽"></span>
<span id="方法-defineexpose"></span>

<ComponentApi name="input" />

## 数据类型

HTMLInputType 与 HTMLInputElement.type 支持的原生类型一致：button、checkbox、color、date、datetime-local、email、file、hidden、image、month、number、password、radio、range、reset、search、submit、tel、text、time、url 和 week。

## 程序化控制

通过组件 ref 可调用下列原生输入操作，完整成员语义见 API 参考。

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Button, Input } from 'brutx-ui-vue'

const field = useTemplateRef<InstanceType<typeof Input>>('field')
</script>

<template>
    <div class="space-y-3">
        <Input ref="field" aria-label="姓名" placeholder="点击按钮聚焦" />
        <Button type="button" @click="field?.focus()">聚焦输入框</Button>
    </div>
</template>
```


## 可访问性

通过 ARIA 属性增强输入框的无障碍可访问性，便于辅助技术（如屏幕阅读器）正确朗读：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const email = ref('')
</script>

<template>
    <Input v-model="email" type="email" aria-label="电子邮箱" required :aria-invalid="false" placeholder="you@example.com" />
</template>
```
