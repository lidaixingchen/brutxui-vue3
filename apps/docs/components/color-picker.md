---
title: ColorPicker 颜色选择器
description: 新粗野主义风格的颜色选择器组件，支持 HEX/RGB/HSL 格式、透明度、预设颜色与历史记录。
---

# ColorPicker 颜色选择器

新粗野主义风格的颜色选择器组件，基于 reka-ui Popover 构建。支持 HEX/RGB/HSL 多种颜色格式、透明度通道、预设颜色调色板和本地存储的颜色历史记录。

## 预览

<ComponentPreview>
  <ColorPickerDemo />
</ComponentPreview>

颜色选择器提供饱和度/亮度选择区域、色相滑块、透明度滑块、支持 HEX、RGB 和 HSL 的输入框、预设颜色和历史记录。

## 安装

<InstallationTabs componentName="color-picker" />

## 用法

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
</script>

<template>
    <ColorPicker v-model="color" aria-label="主题色" placeholder="选择颜色" />
</template>
```

### 触发按钮无障碍名称

触发按钮和弹出面板共用字段名称，优先级为 `ariaLabelledby`、显式 `ariaLabel`、关联的原生 `<label>`，最后是本地化 `title` 回退。未设置两个 ARIA 名称属性时，组件会将本地化占位文案设为 `title`；没有原生 Label 时它可作为无障碍名称，浏览器也可能显示原生悬停提示。关联的 Label 仍作为名称来源，`title` 与可见占位文本或颜色值分开。面板内的色值输入框继续使用颜色格式作为名称。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { ColorPicker, Label } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const id = useId()
</script>

<template>
    <div class="grid gap-2">
        <Label :for="id">品牌颜色</Label>
        <ColorPicker :id="id" v-model="color" />
    </div>
</template>
```

### 指定颜色格式

面板里的输入框使用当前格式作为无障碍名称。独立使用 `ColorPickerInput` 时，无效输入默认在回车或失焦时恢复为绑定颜色。设置 `:confirm-on-blur="false"` 可保留文本供修正。优先提供可见的 `<label>` 或 `ariaLabel`。缺少名称时，输入框通过 `title` 提供本地化的格式名称。

支持 `hex`（默认）、`rgb`、`hsl` 三种格式，`modelValue` 会以对应格式输出。

每个选择器填满所在列。列宽较小时，色值换到色块和操作按钮下方。多个选择器可以使用响应式网格，宽屏并排，窄屏分行。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const rgbColor = ref<string | null>('rgb(239, 71, 111)')
const hslColor = ref<string | null>('hsl(165, 94%, 43%)')
</script>

<template>
    <div class="@container w-full">
        <div class="grid gap-4 @lg:grid-cols-2">
            <ColorPicker v-model="rgbColor" format="rgb" aria-label="RGB 颜色" />
            <ColorPicker v-model="hslColor" format="hsl" aria-label="HSL 颜色" />
        </div>
    </div>
</template>
```

### 透明度通道

启用 `showAlpha` 后，面板会显示透明度滑块，输出值含 alpha 通道：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#4A90D999')
</script>

<template>
    <ColorPicker v-model="color" show-alpha aria-label="叠加色" />
</template>
```

### 预设颜色

内置 Tailwind CSS 默认调色板，也可自定义预设：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const presets = [
    '#FF6B6B',
    '#4ECDC4',
    '#FFE66D',
    '#EF476F',
    '#7FB069',
]
</script>

<template>
    <ColorPicker v-model="color" :presets="presets" aria-label="项目配色" />
</template>
```

预设也支持带标签的对象格式（可选 `disabled` 字段禁用单个色块）：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const presets = [
    { label: '珊瑚红', value: '#FF6B6B' },
    { label: '薄荷青', value: '#4ECDC4' },
    { label: '已停用', value: '#999999', disabled: true },
]
</script>

<template>
    <ColorPicker v-model="color" :presets="presets" aria-label="品牌色板" />
</template>
```

### 颜色历史记录

启用 `showHistory` 后，用户选择的颜色会自动记录到历史，默认存储在 localStorage：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>(null)
const historyLimit = 20
</script>

<template>
    <ColorPicker
        v-model="color"
        aria-label="最近使用的颜色"
        show-history
        :history-max="historyLimit"
        history-storage-key="my-app-color-history"
    />
</template>
```

### 可清除

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#EF476F')
</script>

<template>
    <ColorPicker v-model="color" clearable aria-label="背景色" />
</template>
```

### 禁用状态

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#EF476F')
</script>

<template>
    <ColorPicker v-model="color" disabled aria-label="固定色" />
</template>
```

### 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸 |
| `default` | 默认尺寸 |
| `lg` | 大尺寸 |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#EF476F')
</script>

<template>
    <div class="grid gap-4">
        <ColorPicker v-model="color" size="sm" aria-label="小号取色器" />
        <ColorPicker v-model="color" aria-label="默认取色器" />
        <ColorPicker v-model="color" size="lg" aria-label="大号取色器" />
    </div>
</template>
```

## 数据类型

| 格式 | 示例 | 说明 |
|------|------|------|
| `hex` | `#FF6B6B` / `#FF6B6B80` | 十六进制（含 alpha 时追加两位） |
| `rgb` | `rgb(255, 107, 107)` / `rgba(255, 107, 107, 0.5)` | RGB 函数表示法 |
| `hsl` | `hsl(0, 100%, 71%)` / `hsla(0, 100%, 71%, 0.5)` | HSL 函数表示法 |

## 组合式函数

`ColorPicker` 组件的弹出面板触发、颜色格式归一化、清除、确认等逻辑已抽取为独立的 `useColorPicker` 组合式函数，可在需要构建完全自定义触发器或调色面板时单独使用。它负责管理面板开关状态、显示值与 `modelValue` 的同步、按目标格式归一化展示，并通过传入的 `emit` 触发 `open` / `close` / `change` / `update:modelValue` 事件。

在组件的 `<script setup lang="ts">` 中读取响应式颜色值。

```ts
import { useColorPicker } from 'brutx-ui-vue'

const props = defineProps<{ modelValue?: string | null }>()

const emit = defineEmits<{
    'update:modelValue': [value: string | null]
    'change': [value: string | null]
    'open': []
    'close': []
}>()

const {
    open,                  // 面板是否打开
    displayValue,          // 面板内当前显示的值
    normalizedDisplay,     // 按目标格式归一化后的展示字符串
    swatchStyle,           // 触发器色块的内联样式
    handlePanelUpdate,     // 面板值更新回调
    handlePanelConfirm,    // 面板确认回调
    handlePanelClear,      // 面板清除回调
    handleClearClick,      // 触发器清除按钮点击回调
    handleTriggerKeydown,  // 触发器键盘事件回调
} = useColorPicker({
    modelValue: () => props.modelValue,
    format: 'hex',
    showAlpha: false,
    disabled: false,
    emit,
})
```

### 选项

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `modelValue` | `MaybeRefOrGetter<string \| null \| undefined>` | `undefined` | 当前选中颜色，省略时使用内部状态 |
| `format` | `MaybeRefOrGetter<'hex' \| 'rgb' \| 'hsl'>` | `'hex'` | 颜色格式 |
| `showAlpha` | `MaybeRefOrGetter<boolean>` | `false` | 是否支持透明度通道 |
| `disabled` | `MaybeRefOrGetter<boolean>` | `false` | 是否禁用 |
| `openProp` | `MaybeRefOrGetter<boolean \| undefined>` | `undefined` | 外部控制的开关状态 |
| `emitUpdateOpen` | `(value: boolean) => void` | — | 请求打开或关闭时通知父组件 |
| `emit` | `ColorPickerEmit` | — | 触发事件的函数（必填，类型与组件 emits 一致） |

### 返回值

| 属性 | 类型 | 说明 |
|------|------|------|
| `open` | `Ref<boolean>` | 面板是否打开 |
| `displayValue` | `Readonly<Ref<string \| null>>` | 面板内当前显示的值 |
| `normalizedDisplay` | `ComputedRef<string \| null>` | 按 `format` 归一化后的展示字符串（无法解析时为 `null`） |
| `swatchStyle` | `ComputedRef<{ backgroundColor: string }>` | 触发器色块的内联样式 |
| `handlePanelUpdate(value)` | `(value: string \| null) => void` | 面板值更新时调用，同步 `displayValue` 并触发 `update:modelValue` |
| `handlePanelConfirm(value)` | `(value: string \| null) => void` | 面板确认时调用，发布尚未预览的值，触发 `change` 并关闭面板 |
| `handlePanelClear()` | `() => void` | 面板清除时调用，触发 `update:modelValue(null)` / `change(null)` |
| `handleClearClick(event)` | `(event: Event) => void` | 触发器清除按钮点击回调，阻止事件冒泡并清除 |
| `handleTriggerKeydown(event)` | `(event: KeyboardEvent) => void` | 触发器键盘事件回调，`Enter` / `Space` 打开面板（禁用时不响应） |

传给 `emit` 的函数应支持上方四种事件。

## 程序化控制

`ColorPicker` 实例的 `open` 属性是可读写的布尔值。读取它可以查询面板状态，赋值可以打开或关闭面板。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, ColorPicker } from 'brutx-ui-vue'

const color = ref<string | null>('#06D6A0')
const pickerRef = ref<InstanceType<typeof ColorPicker> | null>(null)

function setPickerOpen(open: boolean) {
    if (pickerRef.value) pickerRef.value.open = open
}
</script>

<template>
    <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <ColorPicker ref="pickerRef" v-model="color" class="h-full" aria-label="强调色" />
        <div class="grid gap-2">
            <Button type="button" size="sm" variant="primary" class="px-2"
                :disabled="pickerRef?.open" aria-haspopup="dialog" @click="setPickerOpen(true)">
                打开
            </Button>
            <Button type="button" size="sm" variant="outline" class="px-2"
                :disabled="!pickerRef?.open" @click="setPickerOpen(false)">
                关闭
            </Button>
        </div>
    </div>
</template>
```


## API 参考

<span id="暴露的-api"></span>
<span id="事件"></span>

<ComponentApi name="color-picker" />

## 可访问性

### 触发器

| 按键 | 操作 |
|------|------|
| `Enter` / `Space` | 打开面板（禁用时不响应） |
| `Escape` | 关闭面板 |

输入法组字期间、外层已取消的按键和组合快捷键不会触发调色或确认。`Shift` 配合方向键可加速调色。

面板内输入有效颜色时，`update:modelValue` 会实时发出预览值。在输入框或滑块上按 `Enter`、点击确认或选择色块会提交当前操作，发出一次 `change`。清除会提交 `null`。面板内失焦只整理有效文本。颜色还没写完时，确认会保留文本并聚焦输入框。可继续修正，也可直接用色盘、滑块、色块或清除操作替换输入。按 `Escape` 关闭面板时不会发出 `change` 或写入历史。已通过 `v-model` 接收的预览值仍由父组件持有。

可用高度不足时，面板整体滚动。向下滚动可使用输入框和确认按钮，也可以按 `Tab` 或 `Shift` + `Tab` 在控件之间移动。焦点会随控件滚入视野。

### 饱和度/亮度区域

色盘通过 `aria-valuetext` 同时提供饱和度和亮度。按上下键调整时，可以从无障碍值中读取新的亮度百分比。

| 按键 | 操作 |
|------|------|
| `←` / `→` | 调整饱和度（步长 1，Shift 步长 10） |
| `↑` / `↓` | 调整亮度（步长 1，Shift 步长 10） |
| `Home` / `End` | 将饱和度设为 0% / 100%，保留亮度 |

### 色相滑块

| 按键 | 操作 |
|------|------|
| `←` / `↓`，`→` / `↑` | 沿色环减小或增大色相，每次 1°，按住 `Shift` 每次 15° |
| `Home` / `End` | 移到色带左端 0° / 右端 360° |

### 透明度滑块

| 按键 | 操作 |
|------|------|
| `←` / `↓`，`→` / `↑` | 减小或增大 Alpha 值，每次 0.01，按住 `Shift` 每次 0.1 |
| `Home` / `End` | 完全透明 / 完全不透明 |

### 预设与历史色块

按 `Tab` 聚焦预设色或历史色，按 `Enter` 或空格键选择。已选色块中间显示方形标记，并通过 `aria-pressed` 标明状态。焦点外框随键盘移动。启用强制颜色模式时，色块、色盘和色带保留原色，边界与焦点使用系统配色。

历史记录会过滤无效色值。无效的预设色块会变淡并禁用，键盘导航会跳过它们。

## 常见问题

**Q: 切换 `format` 后，之前的 `modelValue` 值格式不匹配怎么办？**

A: 组件内部会自动将已有的颜色值归一化为当前 `format` 对应的格式。例如，从 `hex` 切换到 `rgb` 时，之前的 `#FF6B6B` 会被自动转换为 `rgb(255, 107, 107)`。无需手动处理格式转换。

**Q: 颜色历史记录存储在哪里？如何清除？**

A: 颜色历史记录默认存储在浏览器的 `localStorage` 中，键名由 `historyStorageKey` 属性控制（默认为 `'brutx-color-history'`）。可以通过浏览器开发者工具的 Application 面板清除，或在代码中调用 `localStorage.removeItem('brutx-color-history')` 清除。修改 `historyStorageKey` 或 `historyMax` 时，面板即时更新历史列表。关闭 `showHistory` 会暂停历史的显示和写入。

**Q: 启用 `showAlpha` 后输出的值格式有什么变化？**

A: 启用透明度通道后，输出值会包含 alpha 信息。`hex` 格式变为 8 位（如 `#FF6B6B80`），`rgb` 格式变为 `rgba()`，`hsl` 格式变为 `hsla()`。关闭 `showAlpha` 后，输出与色块都使用不透明颜色，预设和历史的选中态也按不透明颜色比较。
