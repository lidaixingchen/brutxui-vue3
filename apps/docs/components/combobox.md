---
title: Combobox 组合框
description: 组合框（下拉搜索选择）组件，支持多选、单选，支持大数据量过滤。
---

# Combobox 组合框

新粗野主义风格的可搜索选择组件。通过 `multiple` 属性切换单选和多选模式。

## 选项交互

鼠标悬停或按方向键时，当前选项显示高亮色块。键盘导航时，行内还会显示焦点环。勾选标记表示已选中的值。默认 Classic 使用柠檬黄配黑字，其他主题使用各自高亮色对。详见[主题定制](/guide/theme#集合选项高亮)。

## 预览

<ComponentPreview>
  <ComboboxDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="combobox" />

## 用法

### 单选模式

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComponentProps } from 'brutx-ui-vue'

const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()

const options = [
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
    { value: 'angular', label: 'Angular' },
    { value: 'svelte', label: 'Svelte' },
]
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        placeholder="Select a framework..."
        search-placeholder="Search frameworks..."
    />
</template>
```

### 多选模式

多选选项的勾选标记和 `aria-selected` 以父组件确认的 `modelValue` 为准。父组件可以接收 `update:modelValue` 后决定是否更新选择。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComponentProps } from 'brutx-ui-vue'

const selected = ref<ComponentProps<typeof Combobox>['modelValue']>([])

const options = [
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
    { value: 'angular', label: 'Angular' },
    { value: 'svelte', label: 'Svelte' },
]
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        multiple
        placeholder="Select frameworks..."
        :max-display="3"
    />
</template>
```

### 加载状态

设置 `loading` 为 `true` 时，搜索框前的放大镜会切换为 `Spinner`，已有选项仍然可选。异步加载完成后，将 `loading` 设为 `false`，此时若没有匹配的选项，列表会显示空结果提示。

下面的示例由父组件传入 `loadOptions`。每次展开时刷新选项，加载失败时保留上次的结果。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComboboxOption, type ComponentProps } from 'brutx-ui-vue'

const props = defineProps<{ loadOptions: () => Promise<ComboboxOption[]> }>()
const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()
const options = ref<ComboboxOption[]>([])
const loading = ref(false)
const failed = ref(false)

async function handleOpen(open: boolean) {
    if (!open || loading.value) return
    loading.value = true
    failed.value = false
    try {
        options.value = await props.loadOptions()
    } catch {
        failed.value = true
    } finally {
        loading.value = false
    }
}
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        :loading="loading"
        @update:open="handleOpen"
    />
    <p v-if="failed" role="alert">加载失败，请重新展开列表再试。</p>
</template>
```

### 创建选项

设置 `creative` 为 `true` 时，若搜索无匹配项且输入框非空，列表顶部显示「创建 '{query}'」选项（文本取自 locale `combobox.create`）。点击该项触发 `create` 事件，参数为去除首尾空格后的搜索文本（显示与事件参数均使用 trim 后的查询，避免创建出带脏空格的 value/label）。

- `Combobox`（单选）：创建后关闭下拉。
- `Combobox`（`multiple`）：创建后**不关闭**下拉，便于继续选择或创建多项。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComponentProps } from 'brutx-ui-vue'

const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()
const options = ref([
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
])

function handleCreate(value: string) {
    options.value.push({ value: value.toLowerCase(), label: value })
    selected.value = value.toLowerCase()
}
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        creative
        @create="handleCreate"
    />
</template>
```

## 数据类型

```ts
interface ComboboxOption {
    value: string
    label: string
    disabled?: boolean
}
```

## API 参考

<span id="事件"></span>
<span id="方法-defineexpose"></span>

<ComponentApi name="combobox" />

## 交互

单选模式下，确认选项后面板关闭。再次选择当前项可清空单选值。多选模式下，面板保持打开，点击选项或按 `Enter` 可切换该项的选中状态。

## 可访问性

- 触发器获得焦点时，按 `↓`、`↑` 或 `Alt + ↓` 展开列表并进入搜索框。用 `↓` 和 `↑` 移动高亮，按 `Enter` 选中当前项，按 `Escape` 关闭列表。
- 输入搜索词时，可用 `Shift + Home` 或 `Shift + End` 选择文本。搜索框为空时，`Shift + ↑` 和 `Shift + ↓` 也能移动高亮。输入法组字或使用组合键确认时，组件会保留选中值。
- 搜索框获得焦点时，可用 `Page Up` 和 `Page Down` 浏览长列表。翻页或将高亮行滚出视野后，高亮会清除。按 `↓` 从当前可见的首个可用结果继续，按 `↑` 从末个可用结果继续。按 `Enter` 确认高亮的结果。
- **名称关联**：使用 `id` 将原生触发按钮与可见 `Label` 的 `for` 关联。名称优先级为 `ariaLabelledby`、`ariaLabel`、关联的可见 `Label`、当前占位文案。占位文案通过原生 `title` 提供名称回退，也会显示浏览器悬停提示；面板内搜索框使用 `combobox.searchLabel` 提供的“搜索选项”名称，并通过 `aria-controls` 关联结果列表。
- 弹层和结果列表沿用触发器的名称。

```vue
<Label for="framework-select">框架</Label>
<Combobox id="framework-select" :options="options" />
```

## 程序化控制

用 `v-model:open` 绑定面板状态。外部按钮可以展开选项，用户选择选项或按下 Escape 时父组件也会收到状态更新。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Combobox, type ComponentProps } from 'brutx-ui-vue'

const open = ref(false)
const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()
const options = [
    { value: 'vue', label: 'Vue' },
    { value: 'svelte', label: 'Svelte' },
]
</script>

<template>
    <Combobox v-model="selected" v-model:open="open" :options="options" aria-label="框架" />
    <Button type="button" @click="open = true">选择框架</Button>
</template>
```

## 常见问题

**Q: 单选模式下再次点击已选中的选项为什么没有反应？**

A: 在 `Combobox` 单选模式下，再次点击已选中的选项会取消选中（值变为 `undefined`）。这是设计行为，用于支持清除选择。如果不需要此行为，可以在父组件中监听 `update:modelValue` 事件，当值变为 `undefined` 时恢复为之前的值。

**Q: 如何实现异步加载选项？**

A: 将 `loading` 设为 `true` 显示加载状态，在数据加载完成后更新 `options` 并将 `loading` 设为 `false`。可以结合下拉展开事件来触发数据加载，避免一次性加载所有数据。

**Q: `creative` 模式下创建的新选项如何持久化？**

A: 组件本身不持久化创建的选项。需要在 `create` 事件的处理函数中手动将新选项添加到 `options` 数组中，并同步更新 `modelValue`。如需持久化存储，可在事件处理中调用后端接口或写入本地存储。
