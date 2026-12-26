---
title: HardcoreInput 硬核输入框
description: 带 8-bit 复古音效、表情反馈和物理震动的表单校验输入框，集成 Form 系统。
---

# HardcoreInput 硬核输入框

输入框校验器的终极形态。通过 Web Audio API 动态合成 8-bit 复古电子音效（零音频依赖），同时在校验结果变化时触发 Neobrutalist 表情弹跳与物理震动。

## 预览

<ComponentPreview>
  <HardcoreInputDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="hardcore-input" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { HardcoreInput } from 'brutx-ui-vue'

const value = ref('')
const minLength = (value: string) => value.length >= 5 || '至少输入 5 个字符'
const hasNumber = (value: string) => /\d/.test(value) || '至少包含一个数字'
</script>

<template>
    <HardcoreInput
        v-model="value"
        aria-label="项目代号"
        placeholder="至少 5 个字符，含数字"
        :rules="[minLength, hasNumber]"
        validate-on="blur"
    />
</template>
```

### 可见标签与原生表单校验

`id`、`name` 和 `required` 会传给原生输入框。可通过 `Label` 的 `for` 关联可见名称；`name` 用作表单提交字段名，`required` 启用浏览器原生必填校验，其他原生和 ARIA 属性也会传给输入框。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, HardcoreInput, Label } from 'brutx-ui-vue'

const id = useId()
const username = ref('')
const submitted = ref(false)
</script>

<template>
    <form class="space-y-3" @submit.prevent="submitted = true">
        <Label :for="id" required>用户名</Label>
        <HardcoreInput :id="id" v-model="username" name="username" required @input="submitted = false" />
        <Button type="submit">检查用户名</Button>
        <p role="status">{{ submitted ? '校验通过' : '' }}</p>
    </form>
</template>
```

### 校验触发时机

| 模式 | 说明 |
| --- | --- |
| `blur` | 失焦时校验（默认） |
| `input` | 每次输入时实时校验 |
| `submit` | 外部调用 `validate()` 时校验 |

### 音效系统

通过 `useAudioEngine` composable 使用 Web Audio API 合成三种音效：

| 音效 | 波形 | 说明 |
| --- | --- | --- |
| `type` | Triangle | 打字音效，带 50ms 节流 |
| `success` | Sine | 校验通过，频率上升 |
| `fail` | Square | 校验失败，频率下降 |

可通过 `sound` prop 禁用音效。

### 视觉反馈

反馈图标位于文字末端。设置 `dir="auto"` 时，图标会随输入内容的实际书写方向换边。

- **成功**时边框使用 `--brutal-success`，并显示墨镜表情。
- **错误**时边框使用 `--brutal-destructive`，并显示生气表情。可设置 `:shake-on-error="false"` 关闭抖动。
- **默认**状态下留出完整的输入空间。

### Form 集成

HardcoreInput 可与 Form 系统集成，当存在于 `FormField` 中时自动同步校验状态：

```vue
<script setup lang="ts">
import { HardcoreInput } from 'brutx-ui-vue'
import { Form, FormField, FormItem, FormLabel, FormControl } from 'brutx-ui-vue/form'

const minLength = (value: string) => value.length >= 5 || '至少输入 5 个字符'
</script>

<template>
    <Form :initial-values="{ username: '' }" label-position="top">
        <FormField v-slot="{ componentField }" name="username">
            <FormItem>
                <FormLabel>用户名</FormLabel>
                <FormControl>
                    <HardcoreInput
                        v-bind="componentField"
                    :model-value="String(componentField.modelValue ?? '')"
                        :rules="[minLength]"
                        validate-on="input"
                        placeholder="至少 5 个字符"
                    />
                </FormControl>
            </FormItem>
        </FormField>
    </Form>
</template>
```

## 组合式函数

### useFormFieldValidation

`HardcoreInput` 内部的校验状态机已抽取为独立的 `useFormFieldValidation` 组合式函数，可在任何自定义表单控件中复用同一套校验逻辑（规则求值、状态机切换、错误消息管理、触发时机控制）。它不依赖 vee-validate，适合无法接入 Form 系统或需要轻量内联校验的场景。

```ts
import { useFormFieldValidation } from 'brutx-ui-vue'
import type { UseFormFieldValidationOptions, ValidationRule, ValidateOn } from 'brutx-ui-vue'

// 校验规则：返回 true 表示通过，返回字符串表示错误消息
const minLength: ValidationRule<string> = (val) => val.length >= 5 || '至少需要 5 个字符'
const hasNumber: ValidationRule<string> = (val) => /\d/.test(val) || '必须包含数字'

const {
    validationState,        // 当前校验状态
    errorMessage,           // 当前错误消息
    validate,               // 主动校验
    reset,                  // 重置为默认状态
    shouldValidateOnInput,  // 是否在 input 时机校验
    shouldValidateOnBlur,   // 是否在 blur 时机校验
} = useFormFieldValidation({
    rules: [minLength, hasNumber],
    validateOn: 'blur',
    defaultErrorMessage: '校验失败',
    onValidationChange: (state, message) => {
        // 状态变化回调，可用于联动音效、震动等副作用
    },
})
```

#### UseFormFieldValidationOptions

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `rules` | `MaybeRefOrGetter<ValidationRule<TValue>[]>` | `[]` | 校验规则数组；为空时 `validate` 永远返回 `true` 并将状态置为 `default` |
| `validateOn` | `MaybeRefOrGetter<'input' \| 'blur' \| 'submit'>` | `'submit'` | 校验触发时机（仅影响 `shouldValidateOnInput` / `shouldValidateOnBlur` 的判定，需调用方自行在对应事件中调用 `validate`） |
| `defaultErrorMessage` | `MaybeRefOrGetter<string>` | `'Invalid value'` | 规则返回 `false` 时的默认错误消息 |
| `onValidationChange` | `(state: ValidationState, message?: string) => void` | — | 校验状态变化时回调（仅在状态实际变化时触发，避免重复） |

#### 返回值

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `validationState` | `Readonly<Ref<ValidationState>>` | 当前校验状态（`'default'`、`'success'` 或 `'error'`），由 `validate` 和 `reset` 更新 |
| `errorMessage` | `Readonly<Ref<string>>` | 当前错误消息，无错误时为空字符串，由 `validate` 和 `reset` 更新 |
| `validate(value)` | `(value: TValue) => boolean` | 对给定值执行校验；通过返回 `true`，失败返回 `false` 并写入 `errorMessage` |
| `reset()` | `() => void` | 重置为 `default` 状态并清空错误消息 |
| `shouldValidateOnInput()` | `() => boolean` | 是否配置为在 input 时机校验 |
| `shouldValidateOnBlur()` | `() => boolean` | 是否配置为在 blur 时机校验 |

#### ValidationRule

```ts
type ValidationRule<TValue> = (value: TValue) => boolean | string
```

规则函数接收当前值，返回 `true` 表示通过，返回 `string` 表示失败并以该字符串作为错误消息，返回 `false` 表示失败并使用 `defaultErrorMessage`。

#### 使用示例

在自定义输入控件中复用同一套校验逻辑：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input, useFormFieldValidation } from 'brutx-ui-vue'

const value = ref('')
const { validationState, errorMessage, validate, shouldValidateOnBlur } = useFormFieldValidation<string>({
    rules: [value => value.length >= 3 || '至少输入 3 个字符'],
    validateOn: 'blur',
})

function onBlur() {
    if (shouldValidateOnBlur()) validate(value.value)
}
</script>

<template>
    <Input
        v-model="value"
        aria-label="项目代号"
        :variant="validationState"
        :error-message="errorMessage"
        @blur="onBlur"
    />
</template>
```

> 提示：`useFormFieldValidation` 不绑定具体控件，所有时机判断（`shouldValidateOnInput` / `shouldValidateOnBlur`）只返回布尔值，由调用方决定在哪个事件中调用 `validate`。`submit` 时机需调用方在外部（如表单提交时）显式调用 `validate`。

## 程序化控制

通过组件 ref 可主动调用校验并读取当前校验状态与错误文案；成员类型和行为见 API 参考。

传入的 `aria-describedby` 保留外部描述引用，并与内部校验错误描述合并。

## API 参考

<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="hardcore-input" />

## 可访问性

- 输入框设置了 `:aria-invalid` 和 `:aria-describedby`
- 错误消息设置了 `aria-live="polite"`
- 当用户偏好 `prefers-reduced-motion: reduce` 时，抖动和弹跳动画被禁用
