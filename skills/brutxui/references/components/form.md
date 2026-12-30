# 表单组件

查找组件的 npm 入口和 CLI 安装名，见[组件索引](../components.md)。下列模板片段可按索引补齐导入。

## Button

```vue
<Button type="submit" variant="primary" size="lg" :loading="isLoading" pending-text="保存中…">
  <template v-if="!isLoading">保存</template>
</Button>
```

- `variant`: `'default' | 'primary' | 'secondary' | 'accent' | 'danger' | 'success' | 'outline' | 'ghost' | 'link'`
- `size`: `'sm' | 'default' | 'lg' | 'xl' | 'icon'`
- 文字按钮按最小高度排版，长标签可换行。`icon` 为方形按钮，只有图标时传入说明动作的 `aria-label`。
- `type`: `'button' | 'submit' | 'reset'` — 为 `submit` 时启用 `pendingText` 行为
- `flair`: `'none' | 'stacked' | 'hazard' | 'ticket'` — 控制按钮装饰
- `pressed` 和 `expanded`: `boolean` — 分别表示切换按钮的按下状态和被控区域的展开状态
- `loading`: `boolean`
- `disabled`: `boolean`
- `pendingText` 为提交按钮的等待文案。`type="submit"` 且 `loading` 为真时，有效插槽内容优先。插槽为空时依次使用 `pendingText` 与语言包的 `submitButton.submitting`。
- `asChild`: `boolean`
- `effect`: `'none' | 'glitch'`，默认 `none`。启用 `glitch` 后，使用 `glitchTrigger` 指定触发方式或调用实例的 `play()`。
- 禁用、加载、启用减少动态效果偏好或 `KeepAlive` 停用时，特效停止。

## Input

```vue
<Input v-model="value" placeholder="请输入..." type="email" />

<!-- 错误消息 -->
<Input
  v-model="email"
  variant="error"
  error-message="请输入有效的邮箱地址"
  placeholder="you@example.com"
/>

<!-- 可清除 -->
<Input v-model="value" clearable @clear="value = ''" />

<!-- 密码切换 -->
<Input v-model="password" type="password" show-password placeholder="请输入密码" />

<!-- 字数统计 -->
<Input v-model="value" :maxlength="100" show-word-limit placeholder="最多 100 个字符" />

<!-- 前缀/后缀插槽 -->
<Input v-model="url" placeholder="请输入网址">
  <template #prepend>https://</template>
  <template #append>.com</template>
</Input>

<!-- 无障碍属性 -->
<Input
  v-model="email"
  aria-label="邮箱地址"
  aria-describedby="email-hint"
  :aria-invalid="hasError"
  :aria-required="true"
/>
```

- `type`: HTML 输入类型，默认 `text`
- `placeholder`: `string`
- `disabled`: `boolean`
- `readonly`: `boolean`
- `variant`: `'default' | 'error' | 'success' | 'inset'` — 默认 `'default'`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `maxlength`: `number` — 最大输入长度
- `clearable`: `boolean` — 悬停时显示清除按钮
- `showPassword`: `boolean` — 显示密码切换按钮（仅 `type="password"` 有效）
- `showWordLimit`: `boolean` — 显示字数统计（需配合 `maxlength`）
- `prefixIcon`: `Component` — 前缀图标
- `suffixIcon`: `Component` — 后缀图标
- `errorMessage`: `string` — 错误消息文本，仅在 `variant="error"` 时显示，使用 `role="alert"` 确保屏幕阅读器自动播报
- `ariaLabel`: `string` — 无障碍标签
- `ariaLabelledby`: `string` — 关联的标签元素 ID
- `ariaDescribedby`: `string` — 描述元素 ID
- `ariaInvalid`: `boolean` — 是否无效
- `ariaRequired`: `boolean` — 是否必填

### Input 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `update:modelValue` | `string` | 值更新时触发 |
| `clear` | — | 点击清除按钮时触发 |

### Input 插槽

| 插槽 | 说明 |
| --- | --- |
| `prepend` | 输入框前置内容（如 URL 协议） |
| `append` | 输入框后置内容（如域名） |

### Input 暴露的 API

通过 `ref` 访问组件实例后可调用以下方法：

| 方法 | 说明 |
| --- | --- |
| `focus()` | 聚焦输入框 |
| `blur()` | 移除焦点 |
| `select()` | 选中输入框中的文本 |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Input } from 'brutx-ui-vue'

const inputRef = ref<InstanceType<typeof Input> | null>(null)
function handleFocus() {
    inputRef.value?.focus()
}
</script>

<template>
    <Input ref="inputRef" placeholder="点击按钮聚焦" />
    <Button type="button" v-on="{ click: handleFocus }">聚焦输入框</Button>
</template>
```

## NumberInput

数字输入框，支持步进操作。将 `v-model` 和 `update:modelValue` 的接收值声明为 `number | null`。清空并提交输入后，组件发出 `null`。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { NumberInput } from 'brutx-ui-vue'

const quantity = ref<number | null>(null)
</script>

<template>
  <NumberInput v-model="quantity" :min="0" :max="100" layout="split" />
</template>
```

继承 reka-ui `NumberFieldRootProps`，额外：

- `layout`: `'split' | 'stacked'` — 默认 `'split'`
- `variant`: `'default' | 'error' | 'success'` — 默认 `'default'`，边框样式变体
- `errorMessage`: `string` — 错误消息文本，仅在 `variant="error"` 时显示
- `placeholder`: `string`

## HardcoreInput

硬核输入框，带音效反馈和校验规则。

```vue
<HardcoreInput
  v-model="email"
  :rules="[(v) => v.includes('@') || '请输入有效邮箱']"
  :sound="true"
  :shake-on-error="true"
  validate-on="blur"
/>
```

- `modelValue`: `string`
- `sound`: `boolean` — 默认 `true`
- `rules`: `Array<(val: string) => boolean | string>`
- `shakeOnError`: `boolean` — 默认 `true`
- `type`: `string`
- `placeholder`: `string`
- `disabled`: `boolean`
- `readonly`: `boolean`
- `validateOn`: `'input' | 'blur' | 'submit'` — 默认 `'blur'`

## Textarea

```vue
<Textarea v-model="content" placeholder="请输入..." :rows="4" />

<!-- 错误消息 -->
<Textarea
  v-model="message"
  variant="error"
  error-message="消息内容不能为空"
  placeholder="请输入消息..."
/>

<!-- 无障碍属性 -->
<Textarea
  v-model="bio"
  aria-label="个人简介"
  aria-describedby="bio-hint"
  :aria-invalid="hasError"
  :aria-required="true"
/>
```

- `placeholder`: `string`
- `rows` 为传给原生 `textarea` 的行数属性。
- `disabled`: `boolean`
- `readonly`: `boolean`
- `variant`: `'default' | 'error' | 'success'` — 默认 `'default'`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `errorMessage`: `string` — 错误消息文本，仅在 `variant="error"` 时显示，使用 `role="alert"` 确保屏幕阅读器自动播报
- `ariaLabel`: `string` — 无障碍标签
- `ariaLabelledby`: `string` — 关联的标签元素 ID
- `ariaDescribedby`: `string` — 描述元素 ID
- `ariaInvalid`: `boolean` — 是否无效
- `ariaRequired`: `boolean` — 是否必填

### Textarea 暴露的 API

通过 `ref` 访问组件实例后可调用以下方法：

| 方法 | 说明 |
|------|------|
| `focus()` | 聚焦文本域 |
| `blur()` | 移除焦点 |
| `select()` | 选中文本域中的文本 |

## Label

```vue
<Label for="email" size="default" :required="true">邮箱地址</Label>
```

- `for`: `string`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `required`: `boolean` — 默认 `false`，为 true 时渲染红色 `*` 星号并设 `aria-required`

## Checkbox

```vue
<Checkbox id="terms" v-model:checked="checked" />
```

- `checked`: `boolean | 'indeterminate'`（`v-model:checked`）
- `disabled`: `boolean`
- `ariaLabel`: `string` — 无障碍标签，未提供时使用 locale 默认值 `t('checkbox.check')`

选中部分子项时，可将 `checked` 设为 `indeterminate` 显示横线。

## Switch

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Label, Switch } from 'brutx-ui-vue'

const enabled = ref(false)
</script>

<template>
  <Label for="notifications">接收通知</Label>
  <Switch id="notifications" v-model="enabled" name="notifications" value="enabled" />
</template>
```

- `modelValue` 支持 `boolean | null`，`null` 表示关闭。用 `v-model` 接收布尔值更新。
- 使用内部状态时，通过 `defaultValue` 设置初值和原生表单重置值。
- 通过 `name` 登记表单字段，开启且可用时提交 `value`，其默认值为 `on`。设置 `required` 要求开关在表单提交时开启。
- `Label` 的 `for` 对应 `Switch` 的 `id`。`showLabels` 控制滑钮中的状态标记。

## RadioGroup

```vue
<RadioGroup v-model="selected">
  <RadioGroupItem value="a" id="r1" />
  <RadioGroupItem value="b" id="r2" />
</RadioGroup>
```

通过 `v-model` 绑定选项的字符串 `value`。要默认选中第一项，将 `selected` 初始化为 `a`。

## Select

选项来自数据列表时，用 `options` 生成触发器和菜单。需要控制菜单项、分组或触发器内容时，在同一个 `Select` 中用默认插槽组合。

### 数据驱动

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select } from 'brutx-ui-vue/select'

const fruit = ref<string>()
const options = [
  { value: 'orange', label: '橙子', category: 'citrus', categoryName: '柑橘类' },
  { value: 'lemon', label: '柠檬', category: 'citrus', categoryName: '柑橘类' },
  { value: 'pear', label: '梨', category: 'other', categoryName: '其他' },
]
</script>

<template>
  <Select
    v-model="fruit"
    :options="options"
    ariaLabel="水果"
    placeholder="请选择水果"
    group-field="category"
    group-label="categoryName"
    clearable
  />
</template>
```

选项包含字符串 `value`、`label` 和可选的 `disabled`。`group-field` 指定选项的分组键，`group-label` 指定组名字段。清除后 `v-model` 更新为 `undefined`。在原生表单中可用 `name` 参与提交，启用 `required` 时内置触发器会隐藏清除按钮。

### 插槽组合

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { SelectValue } from 'reka-ui'
import { Select, SelectContent, SelectItem, SelectTrigger } from 'brutx-ui-vue/select'

const fruit = ref<string>()
</script>

<template>
  <Select v-model="fruit">
    <SelectTrigger ariaLabel="水果" clearable :model-value="fruit" @clear="fruit = undefined">
      <SelectValue placeholder="请选择水果" />
    </SelectTrigger>
    <SelectContent position="popper">
      <SelectItem value="orange">橙子</SelectItem>
      <SelectItem value="pear">梨</SelectItem>
    </SelectContent>
  </Select>
</template>
```

从 `brutx-ui-vue/select` 导入 `Select` 和带样式的触发器、面板、选项、分组标签等部件。从 `reka-ui` 导入 `SelectValue`，自定义分组时也从这里导入 `SelectGroup`。需要单独使用 Reka UI 根原语时，从 `reka-ui` 导入 `SelectRoot`。

自定义触发器时，把当前值传给 `SelectTrigger` 的 `model-value`，并处理 `clear`。需要在触发器下方显示错误时用 `variant="error"` 和 `error-message`。

## Combobox

```vue
<Combobox
  :options="[{ value: 'vue', label: 'Vue.js' }]"
  v-model="framework"
  placeholder="选择框架"
  search-placeholder="搜索..."
  empty-text="没有结果"
  :loading="isLoading"
  :creative="true"
  @create="handleCreate"
/>
```

- `options`: `ComboboxOption[]` — `{ value: string; label: string; disabled?: boolean }[]`
- `modelValue`: `string`
- `placeholder`: `string`
- `searchPlaceholder`: `string`
- `emptyText`: `string`
- `disabled`: `boolean`
- `loading`: `boolean` — 默认 `false`，列表底部显示 Spinner
- `creative`: `boolean` — 默认 `false`，输入无匹配项时显示"创建 '{query}'"选项
- Events: `update:modelValue`, `create(query: string)` — creative 模式下选择创建项时触发

> Combobox 多选模式同步支持 `loading`/`creative`/`create`，但创建后不关闭下拉（多选模式保持打开）。

### Combobox 暴露的 API

| 属性/方法 | 类型 | 说明 |
| --- | --- | --- |
| `open` | `Ref<boolean>` | 下拉面板是否展开 |
| `searchQuery` | `Ref<string>` | 当前搜索关键词 |
| `selectedValue` | `ComputedRef<string \| undefined>` | 当前选中值（只读） |
| `focus` | `() => void` | 聚焦触发器 |

## TreeSelect

树形下拉选择器，基于 Popover + 递归节点组件构建。

```vue
<TreeSelect
  :nodes="[
    { id: '1', label: '文档', children: [
      { id: '1-1', label: '指南' },
      { id: '1-2', label: 'API' },
    ]},
    { id: '2', label: '源码' },
  ]"
  v-model="selected"
  placeholder="选择节点..."
  searchable
  clearable
/>
```

- `nodes`: `TreeNode[]` — 树形数据
- `modelValue`: `string | string[]` — 单选为 string，多选为 string[]
- `multiple`: `boolean` — 默认 `false`
- `searchable`: `boolean` — 默认 `true`
- `clearable`: `boolean` — 默认 `false`
- `placeholder`: `string`
- `searchPlaceholder`: `string`
- `emptyText`: `string`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `maxDisplay`: `number` — 多选时最多显示标签数，默认 `3`
- `maxHeight`: `string` — 下拉列表最大高度，默认 `'15rem'`
- `itemVariant`: `'default' | 'primary' | 'secondary'` — 下拉项的变体（选中高亮颜色），默认 `'default'`
- `disabled`: `boolean`

TreeNode: `{ id: string; label: string; children?: TreeNode[]; disabled?: boolean; icon?: string; data?: unknown }`

### TreeSelect 暴露的 API

| 属性/方法 | 类型 | 说明 |
| --- | --- | --- |
| `open` | `Ref<boolean>` | 下拉面板是否展开 |
| `searchQuery` | `Ref<string>` | 当前搜索关键词 |
| `selectedNodes` | `ComputedRef<TreeNode[]>` | 多选模式下选中的节点列表（只读） |
| `expandedIds` | `Ref<Set<string>>` | 当前展开的节点 ID 集合 |
| `focus` | `() => void` | 聚焦触发器 |

## Slider

```vue
<Slider v-model="value" :min="0" :max="100" :step="5" orientation="horizontal" :marks="[0, 25, 50, 75, 100]" :show-tooltip="true" />
```

- `modelValue`: `number[]`
- `min`: `number` — 默认 `0`
- `max`: `number` — 默认 `100`
- `step`: `number` — 默认 `1`
- `disabled`: `boolean`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `variant`: `'default' | 'primary' | 'secondary' | 'accent' | 'success'` — 默认 `'default'`
- `orientation`: `'horizontal' | 'vertical'` — 默认 `'horizontal'`，透传给 reka-ui 原语
- `marks`: `number[]` — 渲染刻度标记
- `showTooltip`: `boolean` — 默认 `false`，拖拽时显示当前值

### Slider 暴露的 API

| 属性/方法 | 类型 | 说明 |
| --- | --- | --- |
| `currentValue` | `ComputedRef<number[]>` | 当前滑块值（只读） |
| `setValue` | `(value: number[]) => void` | 设置滑块值 |

## Toggle

```vue
<Toggle v-model="isOn" aria-label="加粗" variant="outline" size="sm">B</Toggle>
```

- `modelValue`: `boolean`（`v-model`）。需要组件管理状态时，用 `defaultValue` 指定初始值。
- `variant`: `'default' | 'outline'`
- `size`: `'default' | 'sm' | 'lg'`
- `disabled`: `boolean`
- `loading`: `boolean` — 默认 `false`，loading 时显示 Loader2 spinner 并自动禁用，设置 `aria-busy="true"`
- `ariaLabel`: `string` — 无障碍标签

## ToggleGroup

```vue
<ToggleGroup type="multiple" v-model="selected" orientation="horizontal">
  <ToggleGroupItem value="bold">B</ToggleGroupItem>
  <ToggleGroupItem value="italic">I</ToggleGroupItem>
</ToggleGroup>
```

- `type`: `'single' | 'multiple'` — 默认 `'single'`
- `modelValue`: `string | string[]`
- `variant`: `'default' | 'outline'`
- `size`: `'default' | 'sm' | 'lg'`
- `orientation`: `'horizontal' | 'vertical'` — 默认 `'horizontal'`，vertical 时容器 flex-col 并透传 aria-orientation

## TagsInput

```vue
<TagsInput v-model="tags">
  <TagsInputInput placeholder="添加标签..." />
  <TagsInputItem v-for="tag in tags" :key="tag" :value="tag">
    <TagsInputItemText>{{ tag }}</TagsInputItemText>
    <TagsInputItemDelete />
  </TagsInputItem>
</TagsInput>
```

子组件：TagsInput, TagsInputInput, TagsInputItem, TagsInputItemText, TagsInputItemDelete

- `ariaLabel`: `string` — 无障碍标签，未提供时使用 locale 默认值 `t('tagsInput.label')`

## Calendar

基于 v-calendar DatePicker 构建，支持单日期和日期范围选择。需要额外安装 `v-calendar`。

```vue
<Calendar v-model="selectedDate" />
<Calendar v-model="dateRange" :is-range="true" />
```

- `modelValue`: `Date | Date[] | null`
- `isRange`: `boolean` — 默认 `false`
- `disabled`: `boolean` — 默认 `false`

## ColorPicker

颜色选择器，基于 reka-ui Popover 构建。支持 HEX/RGB/HSL 格式、透明度、预设颜色和历史记录。

```vue
<ColorPicker v-model="color" format="hex" :show-alpha="true" />
<ColorPicker v-model="color" :presets="['#FF6B6B', '#4ECDC4']" :show-history="true" />
```

- `modelValue`: `string | null`
- `format`: `'hex' | 'rgb' | 'hsl'` — 默认 `'hex'`
- `showAlpha`: `boolean` — 默认 `false`
- `presets`: `string[] | ColorPreset[]`
- `showPresets`: `boolean` — 默认 `true`
- `showHistory`: `boolean` — 默认 `true`
- `historyMax`: `number` — 默认 `8`
- `historyStorageKey`: `string`
- `disabled`: `boolean` — 默认 `false`
- `clearable`: `boolean` — 默认 `false`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`

## DatePicker

日期选择器组件族，基于 v-calendar + reka-ui Popover。需要额外安装 `v-calendar`。包含 7 个组件：

```vue
<DatePicker v-model="date" :shortcuts="shortcuts" :clearable="true" />
<DatePickerRange v-model="range" start-placeholder="开始" end-placeholder="结束" />
<DateTimePicker v-model="dt" :show-seconds="true" :time-step="{ minute: 15 }" />
<TimePicker v-model="time" :show-seconds="true" />
<WeekPicker v-model="week" :week-starts-on="1" />
<MonthPicker v-model="month" />
<YearPicker v-model="year" />
```

### DatePicker

- `modelValue`: `Date | null`
- `displayFormat`: `string` — 默认 `'YYYY-MM-DD'`，支持 YYYY/YY/MM/DD/HH/mm/ss/WW token
- `minDate` / `maxDate`: `Date`
- `disabled` / `readonly` / `clearable`: `boolean`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `variant`: `'default' | 'error' | 'success'`
- `shortcuts`: `DatePickerShortcut[]` — `{ label: string; value: Date | (() => Date) }`

### DatePickerRange

- `modelValue`: `[Date, Date] | null`
- `displayFormat`: `string` — 默认 `'YYYY-MM-DD'`
- `startPlaceholder` / `endPlaceholder` / `separator`: `string`
- `minDate` / `maxDate`: `Date`
- `disabled` / `clearable`: `boolean`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `variant`: `'default' | 'error' | 'success'`
- `shortcuts`: `DatePickerRangeShortcut[]` — `{ label: string; value: [Date, Date] | (() => [Date, Date]) }`

### DateTimePicker

- `modelValue`: `Date | null`
- `displayFormat`: `string` — 默认 `'YYYY-MM-DD HH:mm'`（showSeconds 时含 ss）
- `showSeconds`: `boolean` — 默认 `false`
- `timeStep`: `{ hour?: number; minute?: number; second?: number }`
- `shortcuts`: `DatePickerShortcut[]`

### TimePicker

- `modelValue`: `Date | null`
- `showSeconds`: `boolean` — 默认 `false`
- `timeStep`: `{ hour?: number; minute?: number; second?: number }`

### WeekPicker

- `modelValue`: `Date | null`（自动对齐到周起始日，整周高亮）
- `displayFormat`: `string` — 默认 `'YYYY-WW'`
- `weekStartsOn`: `0 | 1` — 默认 `1`（0=周日，1=周一）
- `minDate` / `maxDate`: `Date`
- `disabled` / `readonly` / `clearable`: `boolean`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `variant`: `'default' | 'error' | 'success'`
- `shortcuts`: `DatePickerShortcut[]`

### MonthPicker

- `modelValue`: `Date | null`
- `displayFormat`: `string` — 默认 `'YYYY-MM'`
- `minDate` / `maxDate`: `Date`
- `disabled` / `readonly` / `clearable`: `boolean`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `variant`: `'default' | 'error' | 'success'`

### YearPicker

- `modelValue`: `Date | null`
- `displayFormat`: `string` — 默认 `'YYYY'`
- `minDate` / `maxDate`: `Date`
- `disabled` / `readonly` / `clearable`: `boolean`
- `size`: `'sm' | 'default' | 'lg'` — 默认 `'default'`
- `variant`: `'default' | 'error' | 'success'`

所有组件共享事件：`update:modelValue`、`change`、`open`、`close`。

- 暴露 (DatePicker): `open` (`Ref<boolean>`) — 基础 DatePicker 组件可通过 ref 程序化控制面板开关

## Form

用 `Form` 配合 `vee-validate@^4.15.1` 校验字段并提交。使用 `zod@^4.6.7` 时，可在 `validation-schema` 的字段规则中调用 `safeParse(value)`，成功时返回 `true`，失败时返回 `result.error.issues.map(issue => issue.message)`。需要转换后的数据时，在提交处理函数中使用 Zod 解析后的值。

### 基本用法

```vue
<script setup lang="ts">
import { Form, FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage, Input, Button } from 'brutx-ui-vue'

const schema = {
  username: (value: unknown) => typeof value === 'string' && value.trim().length >= 2 || '请输入至少两个字符',
  email: (value: unknown) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || '请输入有效的邮箱地址',
}

function toInputValue(value: unknown) {
  return typeof value === 'string' ? value : ''
}

const emit = defineEmits<{ submit: [values: Record<string, unknown>] }>()

function onSubmit(values: Record<string, unknown>) {
  emit('submit', values)
}
</script>

<template>
  <Form :validation-schema="schema" @submit="onSubmit">
    <FormField name="username" v-slot="{ componentField }">
      <FormItem>
        <FormLabel>用户名</FormLabel>
        <FormControl>
          <Input v-bind="{ ...componentField, modelValue: toInputValue(componentField.modelValue) }" placeholder="请输入用户名" />
        </FormControl>
        <FormDescription>这是您的公开显示名称。</FormDescription>
        <FormMessage />
      </FormItem>
    </FormField>

    <FormField name="email" v-slot="{ componentField }">
      <FormItem>
        <FormLabel>邮箱</FormLabel>
        <FormControl>
          <Input v-bind="{ ...componentField, modelValue: toInputValue(componentField.modelValue) }" type="email" placeholder="you@example.com" />
        </FormControl>
        <FormMessage />
      </FormItem>
    </FormField>

    <Button type="submit" variant="primary">提交</Button>
  </Form>
</template>
```

### 子组件

| 组件 | 说明 |
|------|------|
| `Form` | 根表单组件，集成 vee-validate |
| `FormField` | 字段包装器，连接表单状态，提供字段上下文 |
| `FormItem` | 标签、控件和消息的布局容器，生成唯一 ID |
| `FormLabel` | 支持错误状态的标签，注入字段上下文 |
| `FormControl` | 输入控件的包装器，通过 slot 提供无障碍属性 |
| `FormDescription` | 输入框下方的辅助文本 |
| `FormMessage` | 验证错误消息，注入字段上下文 |
| `FormWizard` | 多步骤向导式表单 |
| `FormConditional` | 根据表单值动态显示/隐藏字段组 |

### 字段绑定

用 `FormField` 的 `componentField` 插槽绑定控件值和事件。将 `FormLabel`、`FormControl`、`FormDescription` 与 `FormMessage` 放在同一个 `FormItem` 内，让标签、说明和校验错误关联到对应字段。

### Form Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `inline` | `boolean` | `false` | 行内表单布局 |
| `labelPosition` | `'left' \| 'right' \| 'top'` | `'right'` | 标签位置 |
| `labelWidth` | `string \| number` | — | 标签宽度 |
| `scrollToError` | `boolean` | `false` | 验证失败时滚动到第一个错误字段 |
| `size` | `'sm' \| 'default' \| 'lg'` | `'default'` | 统一尺寸 |
| `class` | `string` | — | 自定义类名 |
| `initialValues` | `Record<string, unknown>` | — | 表单初始值 |
| `validationSchema` | `unknown` | — | vee-validate 校验 schema |

### Form 暴露的 API

通过 `ref` 访问组件实例后可调用以下方法：

| 方法 | 返回类型 | 说明 |
| --- | --- | --- |
| `validate()` | `Promise<boolean>` | 验证所有字段，返回 `true` 表示验证通过 |
| `validateField(field)` | `Promise<boolean>` | 验证单个字段 |
| `resetFields()` | `void` | 重置所有字段为初始值 |
| `clearValidate(fields?)` | `void` | 清除指定或所有字段的验证错误 |
| `scrollToField(field)` | `void` | 滚动到指定字段 |

`resetFields()` 与原生表单重置都恢复初始值。字段值或验证 schema 在异步校验期间变化时，表单以当前规则与值为准。

### FormField Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `name` | `string` | —（必填） | 字段名称 |

### FormLabel Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `class` | `string` | — | 自定义类名（错误状态时自动添加 `text-brutal-destructive`） |

### FormControl Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `class` | `string` | — | 自定义类名 |

### FormControl 作用域插槽

把标签、描述和错误状态绑定到单个输入控件。

| 属性 | 类型 | 说明 |
|------|------|------|
| `id` | `string \| undefined` | 与 `FormItem` 关联的控件 ID |
| `class` | `string` | 样式类 |
| `ariaDescribedby` | `string \| undefined` | 关联描述和校验消息的元素 ID |
| `ariaInvalid` | `true \| undefined` | 字段存在校验错误时为 `true` |

```vue
<FormControl v-slot="{ id, ariaDescribedby, ariaInvalid }">
  <Input :id="id" :aria-describedby="ariaDescribedby" :aria-invalid="ariaInvalid" />
</FormControl>
```

### Form 事件

| 事件 | 参数 | 说明 |
|------|------|------|
| `submit` | `Record<string, unknown>` | 表单提交时触发 |

## FormWizard 多步骤表单

基于 Stepper 组件的向导式表单，支持步骤验证和线性导航。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { FormWizard, Input } from 'brutx-ui-vue'

const values = ref<Record<string, unknown>>({ name: '', address: '' })
const emit = defineEmits<{ complete: [values: Record<string, unknown>] }>()

const steps = [
    { id: 'personal', title: '个人信息' },
    { id: 'address', title: '地址' },
]
</script>

<template>
    <FormWizard v-model="values" :steps="steps" @complete="emit('complete', $event)">
        <template #step-personal>
            <Input :model-value="String(values.name ?? '')" placeholder="姓名" @update:model-value="values.name = $event" />
        </template>
        <template #step-address>
            <Input :model-value="String(values.address ?? '')" placeholder="地址" @update:model-value="values.address = $event" />
        </template>
    </FormWizard>
</template>
```

### FormWizard Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `steps` | `FormStep[]` | — | 步骤配置数组（必填） |
| `modelValue` | `Record<string, unknown>` | `{}` | 表单数据（v-model） |
| `initialStep` | `number` | `0` | 初始步骤索引 |
| `validateOnNext` | `boolean` | `true` | 是否在下一步时验证 |
| `showIndicator` | `boolean` | `true` | 是否显示步骤指示器 |
| `linear` | `boolean` | `true` | 是否必须按顺序完成 |
| `class` | `string` | — | 自定义样式类 |

### FormStep 类型

```typescript
interface FormStep {
    id: string
    title: string
    description?: string
    icon?: Component
    validator?: (values: Record<string, unknown>) => ValidationResult
    optional?: boolean
}
```

### ValidationResult 类型

```typescript
interface ValidationResult {
    valid: boolean
    errors: Record<string, string>
}
```

### useFormWizard

在 FormWizard 子组件中获取向导上下文：

```typescript
const {
    currentStep,    // Ref<number> - 当前步骤
    steps,          // ComputedRef<FormStep[]> - 步骤配置
    values,         // ComputedRef<Record<string, unknown>> - 表单数据
    updateValues,   // (values: Record<string, unknown>) => void - 更新表单数据
    nextStep,       // () => void - 下一步
    previousStep,   // () => void - 上一步
    goToStep,       // (step: number) => void - 跳转步骤
    complete,       // () => void - 完成表单
    getStepErrors,  // (step: number) => Record<string, string> | undefined - 获取指定步骤的错误
    isFirstStep,    // ComputedRef<boolean>
    isLastStep,     // ComputedRef<boolean>
    canGoNext,      // ComputedRef<boolean>
} = useFormWizard()
```

### FormWizard 事件

| 事件 | 参数 | 说明 |
|------|------|------|
| `update:modelValue` | `Record<string, unknown>` | 表单数据更新 |
| `step-change` | `[step: number, previousStep: number]` | 步骤切换 |
| `complete` | `Record<string, unknown>` | 表单完成 |
| `validation-error` | `[step: number, errors: Record<string, string>]` | 验证失败 |
| `navigation-blocked` | `[targetStep: number, blockedStep: number]` | 线性模式下导航被阻止 |

## FormConditional 条件字段

用 `initial-values` 设置初始状态。`FormConditional` 从最近的 `Form` 读取字段值。下面的表单在开启企业开票时显示公司名称。

```vue
<script setup lang="ts">
import { Button, Form, FormConditional, FormControl, FormField, FormItem, FormLabel, Input, Switch } from 'brutx-ui-vue'

const emit = defineEmits<{ submit: [values: Record<string, unknown>] }>()
const initialValues = { company: false, companyName: '' }
const showCompany = (values: Record<string, unknown>) => values.company === true
</script>

<template>
  <Form :initial-values="initialValues" @submit="values => emit('submit', values)">
    <FormField v-slot="{ componentField }" name="company">
      <FormItem>
        <FormLabel>企业开票</FormLabel>
        <FormControl>
          <Switch v-bind="{ ...componentField, modelValue: Boolean(componentField.modelValue) }" />
        </FormControl>
      </FormItem>
    </FormField>
    <FormConditional :when="showCompany">
      <FormField v-slot="{ componentField }" name="companyName">
        <FormItem>
          <FormLabel>公司名称</FormLabel>
          <FormControl>
            <Input v-bind="{ ...componentField, modelValue: String(componentField.modelValue ?? '') }" />
          </FormControl>
        </FormItem>
      </FormField>
    </FormConditional>
    <Button type="submit">保存</Button>
  </Form>
</template>
```

### FormConditional Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `when` | `(values: Record<string, unknown>) => boolean` | — | 条件判断函数（必填） |
| `class` | `string` | — | 自定义样式类 |

## useFormFieldValidation

通用表单验证组合式函数，从 HardcoreInput 验证逻辑抽取，可用于任意表单控件。

```typescript
import { useFormFieldValidation } from 'brutx-ui-vue'

const { validationState, errorMessage, validate, reset, shouldValidateOnInput, shouldValidateOnBlur } = useFormFieldValidation({
  rules: [(v) => v.includes('@') || '请输入有效邮箱'],
  validateOn: 'blur',
  onValidationChange: (state, message) => console.log(state, message),
})
```

### Options

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `rules` | `ValidationRule<TValue>[]` | `[]` | 验证规则数组，返回 `true` 或错误消息字符串 |
| `validateOn` | `'input' \| 'blur' \| 'submit'` | `'submit'` | 验证触发时机 |
| `defaultErrorMessage` | `string` | `'Invalid value'` | 默认错误消息 |
| `onValidationChange` | `(state, message?) => void` | — | 验证状态变化回调 |

### 返回值

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `validationState` | `Readonly<Ref<ValidationState>>` | 当前验证状态 |
| `errorMessage` | `Readonly<Ref<string>>` | 错误消息 |
| `validate(value)` | `(value: TValue) => boolean` | 执行验证，返回是否通过 |
| `reset()` | `() => void` | 重置为 default 状态 |
| `shouldValidateOnInput` | `() => boolean` | 是否在 input 时验证 |
| `shouldValidateOnBlur` | `() => boolean` | 是否在 blur 时验证 |

## Upload

在业务页面处理文件选择、上传与重试。将示例中的 `/api/upload` 换成业务服务地址。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Upload, UploadTrigger, UploadFileList, type UploadFile, type UploadRequestOptions } from 'brutx-ui-vue'

const fileList = ref<UploadFile[]>([])

async function handleUpload(options: UploadRequestOptions): Promise<void> {
    const formData = new FormData()
    formData.append('file', options.file)
    const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
        signal: options.signal,
    })
    if (!response.ok) throw new Error('上传失败')
    options.onSuccess(response)
}
</script>

<template>
    <Upload
        v-model:file-list="fileList"
        :http-request="handleUpload"
        accept="image/*"
        :max-size="5 * 1024 * 1024"
    >
        <template #trigger="{ selectFiles, drag, accept, multiple }">
            <UploadTrigger :drag="drag" :accept="accept" :multiple="multiple" @select="selectFiles" />
        </template>
        <template #file-list="{ files, listType, remove, retry }">
            <UploadFileList :files="files" :list-type="listType" @remove="remove" @retry="retry" />
        </template>
    </Upload>
</template>
```

### Upload Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `fileList` | `UploadFile[]` | `[]` | 文件列表，支持 `v-model:fileList` |
| `limit` | `number` | — | 最大文件数量 |
| `multiple` | `boolean` | `true` | 是否支持多选 |
| `accept` | `string` | — | 接受的文件类型 |
| `maxSize` | `number` | — | 最大文件大小（字节） |
| `maxRetries` | `number` | `3` | 最大重试次数 |
| `beforeUpload` | `(file: File) => boolean \| Promise<boolean>` | — | 上传前钩子 |
| `beforeRemove` | `(file: UploadFile) => boolean \| Promise<boolean>` | — | 删除前钩子 |
| `httpRequest` | `(options: UploadRequestOptions) => Promise<void>` | — | 自定义上传实现 |
| `listType` | `'text' \| 'picture' \| 'picture-card'` | `'text'` | 列表显示类型 |
| `autoUpload` | `boolean` | `true` | 选择后是否自动上传 |
| `drag` | `boolean` | `true` | 是否支持拖拽 |

### UploadFile 类型

```typescript
interface UploadFile {
    id: string
    name: string
    size: number
    type: string
    status: 'ready' | 'uploading' | 'success' | 'error' | 'canceled'
    progress: number
    url?: string
    raw?: File
    error?: UploadError
}
```

### 校验、进度与取消

用 `accept`、`max-size` 设置文件类型和大小限制，`max-size` 的单位是字节。需要额外校验时，通过 `before-upload` 返回布尔值或返回布尔值的 Promise。

在 `http-request` 中结算结果。上传成功时调用 `onSuccess(response)`。失败时抛出错误或调用 `onError({ message, status })`。传输库提供进度时，向 `onProgress(percent)` 传入 0 到 100 的数字。

移除文件或卸载组件时，上传组件会中止请求关联的 `signal`。将这个信号传给 HTTP 客户端，以便停止传输。需要在移除前询问用户时，用 `before-remove` 返回布尔值或返回布尔值的 Promise。

## useUpload

自定义上传界面时，可用 `useUpload` 校验文件及管理选中列表。传输由业务代码处理。选项可传普通值、ref 或 getter。

```typescript
import { useUpload } from 'brutx-ui-vue'

const {
    selectedFiles,      // DeepReadonly<Ref<File[]>> - 当前文件列表（只读）
    addFiles,           // (files: FileList | File[]) => File[]
    removeFile,         // (file: File) => void
    clearFiles,         // () => void
    handleFileChange,   // (event: Event) => File[] - 适配 <input type="file" @change>
    validateFileSize,   // (file: File) => boolean
    matchesAccept,      // (file: File) => boolean
    isFileValid,        // (file: File) => boolean
    filterValidFiles,   // (files: File[]) => File[]
} = useUpload({
    maxSize: 5 * 1024 * 1024,   // 5MB
    accept: 'image/*',
    multiple: true,
    initialFiles: [],
})
```

### Options

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `maxSize` | `MaybeRefOrGetter<number \| undefined>` | — | 最大文件大小（字节），超出则校验失败 |
| `accept` | `MaybeRefOrGetter<string \| undefined>` | — | 接受的文件类型（逗号分隔，支持 `.ext` / `mime/*` / `mime`） |
| `multiple` | `MaybeRefOrGetter<boolean \| undefined>` | `true` | 是否支持多选；为 `false` 时 `addFiles` 只保留第一个有效文件 |
| `initialFiles` | `MaybeRefOrGetter<File[]>` | `[]` | 初始文件列表 |

### 返回值

| 属性 | 类型 | 说明 |
|------|------|------|
| `selectedFiles` | `DeepReadonly<Ref<File[]>>` | 当前文件列表（只读） |
| `addFiles` | `(files: FileList \| File[]) => File[]` | 添加文件（自动校验大小/类型），返回实际添加的有效文件 |
| `removeFile` | `(file: File) => void` | 按引用移除单个文件 |
| `clearFiles` | `() => void` | 清空文件列表 |
| `handleFileChange` | `(event: Event) => File[]` | 适配 `<input type="file">` 的 `change` 事件，处理后自动重置 `input.value` |
| `validateFileSize` | `(file: File) => boolean` | 校验文件大小 |
| `matchesAccept` | `(file: File) => boolean` | 校验文件类型是否匹配 `accept` |
| `isFileValid` | `(file: File) => boolean` | 综合校验（大小 + 类型） |
| `filterValidFiles` | `(files: File[]) => File[]` | 过滤出有效文件 |

## Transfer 穿梭框

用左右两栏管理待选和已选条目。`v-model` 保存右栏条目的键。

```vue
<Transfer
  v-model="targetKeys"
  :data="sourceData"
  :filterable="true"
  :titles="['源数据', '已选数据']"
/>
```

### Transfer 属性 (Props)

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `modelValue` / `v-model` | `(string \| number)[]` | `[]` | 右栏目标列表的 Key 数组 |
| `data` | `TransferDataItem[]` | `[]` | 所有源选项列表数据 |
| `filterable` | `boolean` | `false` | 是否开启本地模糊搜索 |
| `filterMethod` | `(query: string, item: TransferDataItem) => boolean` | — | 自定义搜索过滤逻辑 |
| `titles` | `string[]` | 当前语言包的源列表和目标列表标题 | 左右侧列表卡片标题 |
| `buttonTexts` | `string[]` | `['', '']` | 中间穿梭按钮文字文本 |

---

## Rate 评分组件

用 `v-model` 保存分数。开启 `allow-half` 支持半星，展示已有评分时用 `readonly`。

```vue
<Rate
  v-model="score"
  :max="5"
  :allow-half="true"
  size="lg"
/>
```

### Rate 属性 (Props)

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `modelValue` / `v-model` | `number` | `0` | 评分分数 |
| `max` | `number` | `5` | 最大评分星数 |
| `allowHalf` | `boolean` | `false` | 是否允许选择半星分数 |
| `readonly` | `boolean` | `false` | 是否为只读星级展示状态 |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | 星级图标尺寸 |

---

## Cascader 级联选择器

按层级选择路径，例如省、市、区。开启 `multiple` 后，绑定值包含多条路径。

```vue
<Cascader
  v-model="regionPath"
  :options="regionOptions"
  :multiple="false"
  :clearable="true"
  placeholder="请选择省市区"
/>
```

### Cascader 属性 (Props)

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `modelValue` / `v-model` | `CascaderValue` | — | 单选为一维路径数组 `(string \| number)[]`，多选为二维路径数组 `(string \| number)[][]` |
| `options` | `CascaderOption[]` | `[]` | 级联层级数据源 |
| `multiple` | `boolean` | `false` | 是否支持父子层级复选框多选 |
| `clearable` | `boolean` | `false` | 是否支持清除选中项 |
| `placeholder` | `string` | — | 选择框占位字符 |
