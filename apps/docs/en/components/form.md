---
title: Form
description: Organize fields, display errors, and submit forms with vee-validate. Use Zod 4 to write field rules.
translated: true
---

# Form

A neo-brutalist style form system built on vee-validate, providing composable sub-components for structured form layout.

## Demo

<ComponentPreview>
  <FormDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="form" />

Form requires `vee-validate@^4.15.1`. The username and email example also uses Zod 4. If you write your own field rules, you only need vee-validate.

```bash
pnpm add 'vee-validate@^4.15.1' 'zod@^4.6.7'
```

## Usage

For controls with a string model, bind the `textField` slot prop using `v-bind`. It displays an empty string for other values and keeps the original form value until the user edits the field. Use `componentField` when the control needs the original value, such as a date or a number.

Changing field values or starting a new form validation invalidates a submission that is awaiting asynchronous validation. A submission emits `submit` only if it passes validation while still current.

The instance method `validateField(path)` and vee-validate's form-context field validation use the same rules. The schema can validate paths without a separately registered field, such as `users[0].email` managed by `useFieldArray('users')`. The vee-validate context method returns `{ valid, errors }`, and the Form instance returns `valid`.

The example uses `safeParse()` to return `true` or error messages for each field. Field rules preserve the input value, so `trim()` only affects the length check. To submit a trimmed username, use the value parsed by Zod in your submit handler.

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
    username: fieldRule(z.string().trim().min(minLength, 'Username is too short').max(maxLength, 'Username is too long')),
    email: fieldRule(z.email('Enter a valid email address')),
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
                <FormLabel>Username</FormLabel>
                <FormControl>
                    <Input v-bind="textField" required placeholder="Brutx" />
                </FormControl>
                <FormDescription>{{ minLength }} to {{ maxLength }} characters</FormDescription>
                <FormMessage />
            </FormItem>
        </FormField>

        <FormField name="email" v-slot="{ textField }">
            <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                    <Input v-bind="textField" type="email" required placeholder="a@demo.test" />
                </FormControl>
                <FormDescription>Use a sample email. This preview runs locally.</FormDescription>
                <FormMessage />
            </FormItem>
        </FormField>

        <div class="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" class="grow">Submit</Button>
            <Button type="reset" variant="outline" class="grow">Reset</Button>
        </div>
        <p role="status">{{ submitted ? 'Validation passed. No data was sent.' : '' }}</p>
    </Form>
</template>
```

### FormWizard Multi-step Form

A wizard-style form built on the `Stepper` component, supporting step validation, linear navigation, and custom step content.

When steps are reordered, the wizard preserves the active step, completion status, and validation errors by `step.id`. Adding, replacing, or removing a step's `validator` clears that step's validation errors and completion status. If the active step is removed, the wizard selects the step at its former position or the last step if that position is out of range.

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
    { id: 'personal', title: 'Personal Info', validator: required('name', 'Enter a name') },
    { id: 'address', title: 'Address', validator: required('address', 'Enter an address') },
    { id: 'review', title: 'Review' },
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
                <Label :for="nameId" required>Name</Label>
                <Input :id="nameId" v-model="values.name" required />
            </div>
        </template>
        <template #step-address>
            <div class="flex flex-col gap-2">
                <Label :for="addressId" required>Address</Label>
                <Input :id="addressId" v-model="values.address" required />
            </div>
        </template>
        <template #step-review>
            <p>{{ values.name }} · {{ values.address }}</p>
        </template>
    </FormWizard>
    <p role="status">{{ completed ? 'All steps completed.' : '' }}</p>
</template>
```

### FormConditional Conditional Fields

Select an account type to see its fields. The predicate receives all current form values and reads the `value` field to distinguish company and personal accounts.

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
            <p :id="id" class="mb-2 font-bold">Account type</p>
            <RadioGroup v-bind="textField" :aria-labelledby="id" orientation="vertical">
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="`${id}-company`" value="company" />
                    <Label :for="`${id}-company`">Company</Label>
                </div>
                <div class="flex items-center gap-3">
                    <RadioGroupItem :id="`${id}-personal`" value="personal" />
                    <Label :for="`${id}-personal`">Personal</Label>
                </div>
            </RadioGroup>
        </FormField>

        <FormConditional :when="showCompany">
            <FormField name="companyName" v-slot="{ textField }">
                <FormItem>
                    <FormLabel>Company name</FormLabel>
                    <FormControl><Input v-bind="textField" /></FormControl>
                </FormItem>
            </FormField>
        </FormConditional>

        <FormConditional :when="showPersonal">
            <FormField name="idNumber" v-slot="{ textField }">
                <FormItem>
                    <FormLabel>ID number</FormLabel>
                    <FormControl><Input v-bind="textField" /></FormControl>
                </FormItem>
            </FormField>
        </FormConditional>
    </Form>
</template>
```

### Binding FormControl to an Input

`FormControl` requires exactly one root control. Its scoped slot provides the generated ID, description and invalid-state attributes, and the shared form size:

```vue
<script setup lang="ts">
import { Input } from 'brutx-ui-vue'
import { Form, FormField, FormItem, FormLabel, FormControl, FormDescription } from 'brutx-ui-vue/form'
</script>

<template>
    <Form label-position="top" size="lg" class="max-w-sm">
        <FormField name="displayName" v-slot="{ textField }">
            <FormItem>
                <FormLabel>Display name</FormLabel>
                <FormControl v-slot="{ id, ariaDescribedby, ariaInvalid, size }">
                    <Input
                        v-bind="textField"
                        :id="id"
                        :size="size"
                        :aria-describedby="ariaDescribedby"
                        :aria-invalid="ariaInvalid"
                    />
                </FormControl>
                <FormDescription>This name appears in the project member list.</FormDescription>
            </FormItem>
        </FormField>
    </Form>
</template>
```

## Sub-components

| Component | Description |
|-----------|-------------|
| `Form` | Root form component, integrates with vee-validate |
| `FormField` | Field wrapper that connects form state and provides field context |
| `FormItem` | Layout container for label, control, and message; generates unique IDs and applies form layout settings |
| `FormLabel` | Label with error state support, injects field context |
| `FormControl` | Input control wrapper that places the control in the form grid and provides accessibility attributes and size via slot |
| `FormDescription` | Helper text below the input |
| `FormMessage` | Validation error message, injects field context |
| `FormWizard` | Multi-step wizard-style form |
| `FormConditional` | Dynamically shows/hides field groups based on form values |

## Data Types

### FormFieldContext

`FormField` provides `FormFieldContext` to child components via `provide/inject`:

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

`FormItem` provides `FormItemContext` to child components via `provide/inject`:

```ts
interface FormItemContext {
    id: string
    formItemId: string
    formDescriptionId: string
    formMessageId: string
}
```

`FormControl`, `FormLabel`, and `FormMessage` all inject `FormFieldContext` and `FormItemContext`, providing direct access to field values and error states.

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

## Composables

### useFormWizard

Access the wizard context within FormWizard child components:

```ts
const {
    currentStep,    // Ref<number> - Current step, writable to request navigation
    steps,          // ComputedRef<FormStep[]> - Step configuration
    values,         // ComputedRef<Record<string, unknown>> - Form data
    updateValues,   // (values: Record<string, unknown>) => void - Update form data
    nextStep,       // () => void - Go to next step
    previousStep,   // () => void - Go to previous step
    goToStep,       // (step: number) => void - Jump to a step
    complete,       // () => void - Complete the form
    getStepErrors,  // (step: number) => Record<string, string> | undefined - Get errors for a specific step
    isFirstStep,    // ComputedRef<boolean>
    isLastStep,     // ComputedRef<boolean>
    canGoNext,      // ComputedRef<boolean>
} = useFormWizard()
```

You can call `updateValues()` several times in one interaction. The wizard emits the first update immediately, then merges each subsequent patch into the `modelValue` accepted by the parent. `nextStep()`, a forward jump in linear mode, and `complete()` wait for the pending updates and validate the values accepted by the parent. If the parent waits for a remote response to update `modelValue`, request navigation or submission after the parent accepts the change.

Assigning to `currentStep.value` follows the same rules as calling `goToStep()` or using the step indicator. In linear mode, forward jumps require all required steps before the target to be complete. Next completes the current step. With `validateOnNext` enabled, the wizard revalidates required preceding steps against the latest shared values. If a prerequisite is incomplete or fails validation, the wizard stays on the current step and emits `navigation-blocked`. Read validation errors with `getStepErrors()`. Each step transition emits `step-change` once.

## Programmatic Control

Access the Form component instance via `ref` to call the following methods:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Input } from 'brutx-ui-vue'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from 'brutx-ui-vue/form'

const formRef = ref<InstanceType<typeof Form> | null>(null)
const valid = ref(false)
const initialValues = { username: '' }
const schema = {
    username: (value: string) => !!value.trim() || 'Enter a username',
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
                <FormLabel>Username</FormLabel>
                <FormControl><Input v-bind="textField" required /></FormControl>
                <FormMessage />
            </FormItem>
        </FormField>
        <div class="flex flex-wrap gap-3">
            <Button type="button" variant="primary" @click="check">Validate</Button>
            <Button type="button" variant="outline" @click="reset">Reset</Button>
        </div>
        <p role="status">{{ valid ? 'Validation passed.' : '' }}</p>
    </Form>
</template>
```

`clearValidate()` and `clearValidate([])` clear all field errors. `clearValidate(['email'])` clears only the named field's error. Field values are preserved.

`scrollToField('email')` locates a visible control by its `FormField` path. With `scrollToError` enabled, a failed `validate()` scrolls to the first visible invalid control in page order and preserves focus. A failed submission also focuses that control. If focus has moved during asynchronous validation, the form preserves the user’s current position.

Native reset buttons and `HTMLFormElement.reset()` use the `resetFields()` flow when the `reset` event is allowed. The reset restores initial field values and clears validation state. Wait for the view to update before reading `FormData` if you need the updated native control values.

Call `validate()`, `validateField()`, or submit the form as soon as `reset()` returns. Submission handlers created with the injected `handleSubmit` also use the restored field values. Silent validation after a reset updates field validity, and explicit validation displays errors. Match each custom native control's `name` to its registered field path so the native form and field model use the same initial value.

`Form` submissions reflect `initialValues` and field updates. If a `NumberInput` field has no form-level initial value, resetting restores the field model to `undefined` and the control to its own `defaultValue`. Set the field in `initialValues` to share the same initial value across the form model, control, and native submission.

## API Reference

<span id="form-1"></span>
<span id="formfield"></span>
<span id="formitem"></span>
<span id="formlabel"></span>
<span id="formcontrol"></span>
<span id="formdescription"></span>
<span id="formmessage"></span>
<span id="formwizard"></span>
<span id="formconditional"></span>
<span id="form-events"></span>
<span id="formwizard-events"></span>
<span id="exposed-methods-form"></span>

<ComponentApi name="form" />

## Accessibility

### Form Structure

- `FormItem` automatically generates unique IDs, ensuring correct associations between `FormLabel`, `FormControl`, `FormDescription`, and `FormMessage`.
- `FormLabel` is associated with the corresponding input control via the `for` attribute.
- `FormControl` passes `id`, `aria-describedby`, and `aria-invalid` to its root control. `aria-describedby` references only mounted descriptions and errors. Custom wrappers should forward these attributes to the actual input.

### Validation Errors

- On validation failure, `FormLabel` automatically adds the `text-brutal-destructive` style.
- `FormMessage` uses `role="alert"` to ensure screen readers announce error messages promptly.
- The `aria-invalid` attribute on the input control is automatically set to `true`.

### FormWizard Navigation

- The step indicator uses a list and buttons. The current step is marked with `aria-current="step"`.
- Supports keyboard navigation (Tab, Enter, Space).
- After a step change, focus moves to the first editable control or to the step panel when the step has no editable control.
- When validation fails, the error summary appears between the current step content and navigation buttons and uses `role="alert"`.

## FAQ

**Q: Form validation is not triggered on submit. What's wrong?**

A: Check that `vee-validate` is installed, that you passed `:validation-schema="schema"` to `Form`, and that the submit button uses `type="submit"`. To display errors next to a control, wrap it in `FormField`, include a `FormMessage`, and match the field's `name` to its path in the schema.

**Q: How do I skip validation for certain steps in FormWizard?**

A: Set `optional: true` to allow linear navigation to skip the step. With `validateOnNext` enabled, clicking Next on that step or completing the form still runs its `validator`. To skip validation conditionally, have the `validator` return `{ valid: true, errors: {} }` based on the current shared values.

**Q: Why isn't the FormConditional condition function working?**

A: Read fields directly from the `when` argument, for example `values.type`. If the field is named `value`, `values.value` is that field's value. Check the field names and supply initial values via `initialValues`. The predicate can also handle an `undefined` field value explicitly.
