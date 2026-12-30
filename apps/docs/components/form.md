---
title: Form 表单
description: 使用 vee-validate 组织表单字段、显示错误并提交数据，支持用 Zod 4 编写字段规则。
---

# Form 表单

新粗野主义风格的表单系统，基于 vee-validate 构建，提供可组合的子组件用于结构化表单布局。

## 预览

<ComponentPreview>
  <FormDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="form" />

Form 依赖 `vee-validate@^4.15.1`。下面的用户名和邮箱示例还使用了 Zod 4。直接编写字段规则时只需安装 vee-validate。

```bash
pnpm add 'vee-validate@^4.15.1' 'zod@^4.6.7'
```

## 用法

字符串控件可用 `v-bind` 绑定插槽提供的 `textField`。当字段值为其他类型时，控件显示空串，编辑前保留表单原值。日期、数字等需要原始值的控件使用 `componentField`。

异步校验期间，修改字段值或启动新一轮表单校验会使等待中的提交失效。只有仍有效的提交通过校验后才触发 `submit`。

实例的 `validateField(path)` 与 vee-validate 表单上下文的字段校验使用同一套规则。校验模式可覆盖未单独注册的路径，例如由 `useFieldArray('users')` 管理的 `users[0].email`。vee-validate 的上下文方法返回 `{ valid, errors }`，Form 实例返回 `valid`。

示例用 `safeParse()` 将每个字段的校验结果转换为 `true` 或错误消息。字段规则保留输入原值，`trim()` 只影响长度校验。如果提交时需要去掉首尾空格，请在提交处理函数中使用 Zod 解析后的值。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { z } from 'zod'
import { Form, FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from 'brutx-ui-vue/form'
import { Input, Button } from 'brutx-ui-vue'

const submitted = ref(false)
const initialValues = { username: '', email: '' }
const minLength = 2
const maxLength = 50

function fieldRule(field: z.ZodType) {
    return (value: unknown) => {
        const result = field.safeParse(value)
        return result.success || result.error.issues.map(issue => issue.message)
    }
}

const schema = {
    username: fieldRule(z.string().trim().min(minLength, '用户名太短').max(maxLength, '用户名太长')),
    email: fieldRule(z.email('请输入有效的邮箱地址')),
}
</script>

<template>
    <Form
        class="w-full max-w-sm space-y-4"
        :initial-values="initialValues"
        :validation-schema="schema"
        label-position="top"
        autocomplete="off"
        novalidate
        scroll-to-error
        @submit="submitted = true"
        @input="submitted = false"
        @reset="submitted = false"
    >
        <FormField name="username" v-slot="{ textField }">
            <FormItem>
                <FormLabel>用户名</FormLabel>
                <FormControl>
                    <Input v-bind="textField" required placeholder="Brutx" />
                </FormControl>
                <FormDescription>{{ minLength }} 至 {{ maxLength }} 个字符</FormDescription>
                <FormMessage />
            </FormItem>
        </FormField>

        <FormField name="email" v-slot="{ textField }">
            <FormItem>
                <FormLabel>邮箱</FormLabel>
                <FormControl>
                    <Input v-bind="textField" type="email" required placeholder="a@demo.test" />
                </FormControl>
                <FormDescription>仅在本页校验，请使用示例邮箱。</FormDescription>
                <FormMessage />
            </FormItem>
        </FormField>

        <div class="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" class="grow">提交</Button>
            <Button type="reset" variant="outline" class="grow">重置</Button>
        </div>
        <p role="status">{{ submitted ? '校验通过，数据未发送。' : '' }}</p>
    </Form>
</template>
```

### FormWizard 多步骤表单

基于 `Stepper` 组件构建的向导式表单，支持步骤验证、线性导航和自定义步骤内容。

步骤重排时，当前步骤、完成状态和校验错误随 `step.id` 保留。添加、替换或移除某一步骤的 `validator` 时，清除该步骤已有的校验错误和完成状态。移除当前步骤时，向导选择原位置上仍有效的步骤，原位置超出范围时选择最后一步。

```vue
<script setup lang="ts">
import { reactive, ref, useId, watch } from 'vue'
import { FormWizard, type FormStep } from 'brutx-ui-vue/form'
import { Input, Label } from 'brutx-ui-vue'

const nameId = useId()
const addressId = useId()
const values = reactive({ name: '', address: '' })
const completed = ref(false)

watch(values, () => { completed.value = false })

function required(field: keyof typeof values, message: string): NonNullable<FormStep['validator']> {
    return (current) => {
        const value = current[field]
        return typeof value === 'string' && value.trim()
            ? { valid: true, errors: {} }
            : { valid: false, errors: { [field]: message } }
    }
}

const steps = [
    { id: 'personal', title: '个人信息', validator: required('name', '请填写姓名') },
    { id: 'address', title: '地址', validator: required('address', '请填写地址') },
    { id: 'review', title: '确认' },
]
</script>

<template>
    <FormWizard
        :model-value="values"
        :steps="steps"
        @complete="completed = true"
    >
        <template #step-personal>
            <div class="flex flex-col gap-2">
                <Label :for="nameId" required>姓名</Label>
                <Input :id="nameId" v-model="values.name" required />
            </div>
        </template>
        <template #step-address>
            <div class="flex flex-col gap-2">
                <Label :for="addressId" required>地址</Label>
                <Input :id="addressId" v-model="values.address" required />
            </div>
        </template>
        <template #step-review>
            <p>{{ values.name }} · {{ values.address }}</p>
        </template>
    </FormWizard>
    <p role="status">{{ completed ? '步骤已完成。' : '' }}</p>
</template>
```

### FormConditional 条件字段

选择账户类型后，表单会显示对应的字段。判断函数接收当前表单的完整值对象，示例使用 `value` 字段区分企业和个人。

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Input, Label, RadioGroup, RadioGroupItem } from 'brutx-ui-vue'
import { Form, FormConditional, FormControl, FormField, FormItem, FormLabel } from 'brutx-ui-vue/form'

const id = useId()
const initialValues = { value: 'company' }
const showCompany = (values: Record<string, unknown>) => values.value === 'company'
const showPersonal = (values: Record<string, unknown>) => values.value === 'personal'
</script>

<template>
    <Form :initial-values="initialValues" label-position="top" class="max-w-sm space-y-4">
        <FormField name="value" v-slot="{ textField }">
            <p :id="id" class="mb-2 font-bold">账户类型</p>
            <RadioGroup v-bind="textField" :aria-labelledby="id" orientation="vertical">
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="`${id}-company`" value="company" />
                    <Label :for="`${id}-company`">企业</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="`${id}-personal`" value="personal" />
                    <Label :for="`${id}-personal`">个人</Label>
                </div>
            </RadioGroup>
        </FormField>

        <FormConditional :when="showCompany">
            <FormField name="companyName" v-slot="{ textField }">
                <FormItem>
                    <FormLabel>公司名称</FormLabel>
                    <FormControl><Input v-bind="textField" /></FormControl>
                </FormItem>
            </FormField>
        </FormConditional>

        <FormConditional :when="showPersonal">
            <FormField name="idNumber" v-slot="{ textField }">
                <FormItem>
                    <FormLabel>证件号码</FormLabel>
                    <FormControl><Input v-bind="textField" /></FormControl>
                </FormItem>
            </FormField>
        </FormConditional>
    </Form>
</template>
```

### 绑定 FormControl 与输入控件

`FormControl` 要求默认插槽只有一个根控件。作用域插槽提供生成的 ID、描述关联、无效状态和表单统一尺寸：

```vue
<script setup lang="ts">
import { Input } from 'brutx-ui-vue'
import { Form, FormField, FormItem, FormLabel, FormControl, FormDescription } from 'brutx-ui-vue/form'
</script>

<template>
    <Form label-position="top" size="lg" class="max-w-sm">
        <FormField name="displayName" v-slot="{ textField }">
            <FormItem>
                <FormLabel>显示名称</FormLabel>
                <FormControl v-slot="{ id, ariaDescribedby, ariaInvalid, size }">
                    <Input
                        v-bind="textField"
                        :id="id"
                        :size="size"
                        :aria-describedby="ariaDescribedby"
                        :aria-invalid="ariaInvalid"
                    />
                </FormControl>
                <FormDescription>此名称会出现在项目成员列表中。</FormDescription>
            </FormItem>
        </FormField>
    </Form>
</template>
```

## 子组件

| 组件 | 说明 |
| ---- | ---- |
| `Form` | 根表单组件，集成 vee-validate |
| `FormField` | 字段包装器，连接表单状态，提供字段上下文 |
| `FormItem` | 标签、控件和消息的布局容器，生成唯一 ID，并按表单布局配置排列内容 |
| `FormLabel` | 支持错误状态的标签，注入字段上下文 |
| `FormControl` | 输入控件的包装器，按表单布局放入控件列，并通过 slot 提供无障碍属性和尺寸 |
| `FormDescription` | 输入框下方的辅助文本 |
| `FormMessage` | 验证错误消息，注入字段上下文 |
| `FormWizard` | 多步骤向导式表单 |
| `FormConditional` | 根据表单值动态显示/隐藏字段组 |

## 数据类型

### FormFieldContext

`FormField` 通过 `provide/inject` 向子组件提供 `FormFieldContext`：

```ts
interface FormFieldContext {
    name: ComputedRef<string>
    error: Ref<string | undefined>
    value: Ref<unknown>
    setValue: (value: unknown) => void
    setError: (message: string | undefined) => void
}
```

### FormItemContext

`FormItem` 通过 `provide/inject` 向子组件提供 `FormItemContext`：

```ts
interface FormItemContext {
    id: string
    formItemId: string
    formDescriptionId: string
    formMessageId: string
}
```

`FormControl`、`FormLabel`、`FormMessage` 均注入 `FormFieldContext` 和 `FormItemContext`，可直接访问字段值和错误状态。

### FormStep

```ts
interface FormStep {
    id: string
    title: string
    description?: string
    icon?: Component
    validator?: (values: Record<string, unknown>) => ValidationResult
    optional?: boolean
}
```

### ValidationResult

```ts
interface ValidationResult {
    valid: boolean
    errors: Record<string, string>
}
```

## 组合式函数

### useFormWizard

在 FormWizard 子组件中获取向导上下文：

```ts
const {
    currentStep,    // Ref<number> - 当前步骤，赋值时请求导航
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

同一次操作可以多次调用 `updateValues()`。第一份更新立即发出，后续更新依次合并到父组件确认的 `modelValue`。`nextStep()`、线性向前跳转和 `complete()` 会等待同批更新处理完毕，再使用父组件确认的值校验。如果父组件需要等待远程响应才更新 `modelValue`，请在确认后请求导航或提交。

给 `currentStep.value` 赋值与调用 `goToStep()` 等效，步骤指示器也使用这条规则。线性向前跳转要求目标之前的必选步骤都已完成。“下一步”会完成当前步骤。启用 `validateOnNext` 时，向导用最新的共享表单值重新验证必选前置步骤。前置步骤未完成或校验失败时，向导停留在当前步骤并发出 `navigation-blocked`，校验错误可通过 `getStepErrors()` 读取。每次实际切换只发出一次 `step-change`。

## 程序化控制

通过 `ref` 访问 Form 组件实例后可调用以下方法：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Input } from 'brutx-ui-vue'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from 'brutx-ui-vue/form'

const formRef = ref<InstanceType<typeof Form> | null>(null)
const valid = ref(false)
const initialValues = { username: '' }
const schema = {
    username: (value: string) => !!value.trim() || '请输入用户名',
}

async function check() {
    if (formRef.value) valid.value = await formRef.value.validate()
}

function reset() {
    formRef.value?.resetFields()
    valid.value = false
}
</script>

<template>
    <Form
        ref="formRef"
        class="max-w-sm space-y-4"
        :initial-values="initialValues"
        :validation-schema="schema"
        label-position="top"
        scroll-to-error
        novalidate
        @input="valid = false"
        @submit="valid = true"
    >
        <FormField name="username" v-slot="{ textField }">
            <FormItem>
                <FormLabel>用户名</FormLabel>
                <FormControl><Input v-bind="textField" required /></FormControl>
                <FormMessage />
            </FormItem>
        </FormField>
        <div class="flex flex-wrap gap-3">
            <Button type="button" variant="primary" @click="check">校验</Button>
            <Button type="button" variant="outline" @click="reset">重置</Button>
        </div>
        <p role="status">{{ valid ? '校验通过。' : '' }}</p>
    </Form>
</template>
```

`clearValidate()` 或 `clearValidate([])` 清除全部字段错误。`clearValidate(['email'])` 仅清除指定字段的错误，字段值保持原样。

`scrollToField('email')` 按 `FormField` 的字段路径定位可见控件。开启 `scrollToError` 后，`validate()` 失败会按页面顺序滚动到首个可见的错误控件，保留当前焦点。提交失败时还会聚焦该控件。如果异步校验期间焦点已转移，则保留用户当前的位置。

原生重置按钮和 `HTMLFormElement.reset()` 在 `reset` 事件未被取消时复用 `resetFields()`，恢复字段初值并清除校验状态。依赖 Vue 更新后的原生控件值时，可在重置后等待界面更新再读取 `FormData`。

`reset()` 返回后可立即调用 `validate()`、`validateField()` 或提交表单。注入的 `handleSubmit` 提交处理器也会使用恢复后的字段值。重置后的静默校验更新字段有效性，显式校验负责显示错误。自定义原生控件的 `name` 应与登记的字段路径对应，使原生表单和字段模型使用同一初值。

`Form` 的提交值由 `initialValues` 和字段更新决定。若 `NumberInput` 所在字段没有表单初值，重置后字段模型恢复为 `undefined`，控件恢复为自身的 `defaultValue`。需要表单模型、控件和原生提交值使用同一初值时，在 `initialValues` 中设置该字段。

## API 参考

<span id="form"></span>
<span id="formfield"></span>
<span id="formitem"></span>
<span id="formlabel"></span>
<span id="formcontrol"></span>
<span id="formdescription"></span>
<span id="formmessage"></span>
<span id="formwizard"></span>
<span id="formconditional"></span>
<span id="事件"></span>
<span id="form-事件"></span>
<span id="formwizard-事件"></span>
<span id="暴露的方法-form"></span>

<ComponentApi name="form" />

## 可访问性

### 表单结构

- `FormItem` 自动生成唯一 ID，确保 `FormLabel`、`FormControl`、`FormDescription`、`FormMessage` 之间的关联关系正确。
- `FormLabel` 通过 `for` 属性关联到对应的输入控件。
- `FormControl` 将 `id`、`aria-describedby` 和 `aria-invalid` 传给根控件。`aria-describedby` 仅关联当前已挂载的说明和错误段落。自定义包装组件需将这些属性转发到实际输入控件。

### 验证错误

- 验证失败时，`FormLabel` 自动添加 `text-brutal-destructive` 样式。
- `FormMessage` 使用 `role="alert"` 确保屏幕阅读器能及时播报错误信息。
- 输入控件的 `aria-invalid` 属性会自动设置为 `true`。

### FormWizard 导航

- 步骤指示器使用列表和按钮，当前步骤通过 `aria-current="step"` 标识。
- 支持键盘导航（Tab、Enter、Space）。
- 步骤切换后，焦点移到当前步骤的首个可编辑控件，没有可编辑控件时聚焦到步骤面板。
- 校验失败时，错误摘要会出现在当前步骤内容和导航按钮之间，并通过 `role="alert"` 提示。

## 常见问题

**Q: 提交时没有触发表单验证是怎么回事？**

A: 确认已安装 `vee-validate`，向 `Form` 传入了 `:validation-schema="schema"`，并且提交按钮使用 `type="submit"`。要在控件旁显示错误，用 `FormField` 包裹控件并放入 `FormMessage`，使 `name` 与规则中的字段路径一致。

**Q: FormWizard 中如何跳过某些步骤的验证？**

A: 设置 `optional: true` 后，线性跳转可以直接跨过该步骤。启用 `validateOnNext` 时，点击该步骤的“下一步”或完成表单仍会执行其 `validator`。如需按条件跳过验证，可在 `validator` 中根据当前共享值返回 `{ valid: true, errors: {} }`。

**Q: FormConditional 的条件函数为什么不生效？**

A: 请在 `when` 的参数中直接读取字段，例如 `values.type`。若字段名为 `value`，`values.value` 就是这个字段的值。请检查字段名，并通过 `initialValues` 提供初值。条件也可以显式处理字段值为 `undefined` 的情况。
