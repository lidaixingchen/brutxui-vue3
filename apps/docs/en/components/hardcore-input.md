---
title: Hardcore Input
description: Form validation input with 8-bit retro sound effects, emoji feedback, and physical shake, integrated with the Form system.
translated: true
---

# Hardcore Input

The ultimate form input validator. Synthesizes 8-bit retro electronic sound effects on the fly via Web Audio API (zero audio dependencies), while triggering neobrutalist emoji bounces and physical shake on validation state changes.

## Demo

<ComponentPreview>
  <HardcoreInputDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="hardcore-input" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { HardcoreInput } from 'brutx-ui-vue'

const value = ref('')
const minLength = (value: string) => value.length >= 5 || 'Use at least 5 characters.'
const hasNumber = (value: string) => /\d/.test(value) || 'Include a number.'
</script>

<template>
    <HardcoreInput
        v-model="value"
        aria-label="Project code"
        placeholder="5+ characters with a digit"
        :rules="[minLength, hasNumber]"
        validate-on="blur"
    />
</template>
```

### Visible Labels and Native Form Validation

`id`, `name`, and `required` are forwarded to the native input. Associate a visible name with `Label` and `for`; `name` becomes the form submission field name, and `required` enables native browser validation. Other native and ARIA attributes also reach the input.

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
        <Label :for="id" required>Username</Label>
        <HardcoreInput :id="id" v-model="username" name="username" required @input="submitted = false" />
        <Button type="submit">Check username</Button>
        <p role="status">{{ submitted ? 'Valid username' : '' }}</p>
    </form>
</template>
```

### Validation Trigger Modes

| Mode | Description |
|------|-------------|
| `blur` | Validate on blur (default) |
| `input` | Validate in real-time on every input |
| `submit` | Validate when `validate()` is called externally |

### Sound System

Uses Web Audio API via the `useAudioEngine` composable to synthesize three sound effects:

| Sound | Waveform | Description |
|-------|----------|-------------|
| `type` | Triangle | Typing sound with 50ms throttle |
| `success` | Sine | Validation passed, rising frequency |
| `fail` | Square | Validation failed, falling frequency |

Sound can be disabled via the `sound` prop.

### Visual Feedback

The feedback icon sits at the end of the text. With `dir="auto"`, it follows the writing direction of the current value.

- **Success** uses the `--brutal-success` border and shows a sunglasses face.
- **Error** uses the `--brutal-destructive` border and shows an angry face. Set `:shake-on-error="false"` to turn off shaking.
- **Default**: No additional feedback

### Form Integration

HardcoreInput integrates with the Form system. When placed inside a `FormField`, it automatically syncs validation state:

```vue
<script setup lang="ts">
import { HardcoreInput } from 'brutx-ui-vue'
import { Form, FormField, FormItem, FormLabel, FormControl } from 'brutx-ui-vue/form'

const minLength = (value: string) => value.length >= 5 || 'Use at least 5 characters.'
</script>

<template>
    <Form :initial-values="{ username: '' }" label-position="top">
        <FormField v-slot="{ componentField }" name="username">
            <FormItem>
                <FormLabel>Username</FormLabel>
                <FormControl>
                    <HardcoreInput
                        v-bind="componentField"
                    :model-value="String(componentField.modelValue ?? '')"
                        :rules="[minLength]"
                        validate-on="input"
                        placeholder="At least 5 characters"
                    />
                </FormControl>
            </FormItem>
        </FormField>
    </Form>
</template>
```

## Composables

### useFormFieldValidation

The internal validation state machine of `HardcoreInput` has been extracted as a standalone `useFormFieldValidation` composable. It can be reused in any custom form control to share the same validation logic (rule evaluation, state machine transitions, error message management, trigger timing control). It does not depend on vee-validate and is suitable for scenarios where the Form system cannot be used or lightweight inline validation is needed.

```ts
import { useFormFieldValidation } from 'brutx-ui-vue'
import type { UseFormFieldValidationOptions, ValidationRule, ValidateOn } from 'brutx-ui-vue'

// Validation rules: return true for pass, return string for error message
const minLength: ValidationRule<string> = (val) => val.length >= 5 || 'At least 5 characters required'
const hasNumber: ValidationRule<string> = (val) => /\d/.test(val) || 'Must contain a number'

const {
    validationState,        // Current validation state
    errorMessage,           // Current error message
    validate,               // Trigger validation manually
    reset,                  // Reset to default state
    shouldValidateOnInput,  // Whether to validate on input
    shouldValidateOnBlur,   // Whether to validate on blur
} = useFormFieldValidation({
    rules: [minLength, hasNumber],
    validateOn: 'blur',
    defaultErrorMessage: 'Validation failed',
    onValidationChange: (state, message) => {
        // State change callback, can be used for side effects like sound and shake
    },
})
```

#### UseFormFieldValidationOptions

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `rules` | `MaybeRefOrGetter<ValidationRule<TValue>[]>` | `[]` | Array of validation rules; when empty, `validate` always returns `true` and sets state to `default` |
| `validateOn` | `MaybeRefOrGetter<'input' \| 'blur' \| 'submit'>` | `'submit'` | Validation trigger timing (only affects `shouldValidateOnInput` / `shouldValidateOnBlur` determination; the caller must invoke `validate` in the corresponding event) |
| `defaultErrorMessage` | `MaybeRefOrGetter<string>` | `'Invalid value'` | Default error message when a rule returns `false` |
| `onValidationChange` | `(state: ValidationState, message?: string) => void` | — | Callback on validation state change (only triggered when state actually changes, avoiding duplicates) |

#### Return Values

| Property | Type | Description |
|----------|------|-------------|
| `validationState` | `Readonly<Ref<ValidationState>>` | Current validation state (`'default'`, `'success'`, or `'error'`), updated by `validate` and `reset` |
| `errorMessage` | `Readonly<Ref<string>>` | Current error message, empty when there is no error, updated by `validate` and `reset` |
| `validate(value)` | `(value: TValue) => boolean` | Validates the given value; returns `true` on pass, `false` on failure and writes to `errorMessage` |
| `reset()` | `() => void` | Resets to `default` state and clears error message |
| `shouldValidateOnInput()` | `() => boolean` | Whether configured to validate on input |
| `shouldValidateOnBlur()` | `() => boolean` | Whether configured to validate on blur |

#### ValidationRule

```ts
type ValidationRule<TValue> = (value: TValue) => boolean | string
```

A rule function receives the current value. Return `true` to pass, return `string` to fail with that string as the error message, return `false` to fail using `defaultErrorMessage`.

#### Usage Example

Reuse the same validation logic in a custom input control:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input, useFormFieldValidation } from 'brutx-ui-vue'

const value = ref('')
const { validationState, errorMessage, validate, shouldValidateOnBlur } = useFormFieldValidation<string>({
    rules: [value => value.length >= 3 || 'Use at least 3 characters.'],
    validateOn: 'blur',
})

function onBlur() {
    if (shouldValidateOnBlur()) validate(value.value)
}
</script>

<template>
    <Input
        v-model="value"
        aria-label="Project code"
        :variant="validationState"
        :error-message="errorMessage"
        @blur="onBlur"
    />
</template>
```

> Note: `useFormFieldValidation` is not bound to a specific control. All timing checks (`shouldValidateOnInput` / `shouldValidateOnBlur`) only return boolean values, and the caller decides in which event to invoke `validate`. For the `submit` timing, the caller must explicitly invoke `validate` externally (e.g. on form submission).

## Programmatic Control

Use the component ref to trigger validation and read the current validation state and error message; see API Reference for member types and behavior.

An external `aria-describedby` reference is preserved and merged with the internal validation error description.

## API Reference

<ComponentApi name="hardcore-input" />

## Accessibility

- Input has `:aria-invalid` and `:aria-describedby` set
- Error message has `aria-live="polite"`
- Shake and bounce animations are disabled when user prefers `prefers-reduced-motion: reduce`
