---
title: Feedback Form
description: Feedback form block with name, email, subject, and message fields.
translated: true
---

# Feedback Form

A Neo-Brutalist feedback form featuring a title, description, and complete form fields (name, email, subject, message) with a submit button.

## Demo

<ComponentPreview>
  <FeedbackFormDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="feedback-form" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { FeedbackForm } from 'brutx-ui-vue'

const success = ref(false)
</script>

<template>
    <div @input="success = false">
        <FeedbackForm
            description="Use sample details. Submission is simulated locally."
            @submit="success = true"
        />
        <p role="status">{{ success ? 'The form is valid.' : '' }}</p>
    </div>
</template>
```

### Custom Text

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { FeedbackForm } from 'brutx-ui-vue'

const success = ref(false)
</script>

<template>
    <div @input="success = false">
        <FeedbackForm
            title="Contact us"
            description="Try a sample message locally."
            submit-text="Check message"
            @submit="success = true"
        />
        <p role="status">{{ success ? 'The form is valid.' : '' }}</p>
    </div>
</template>
```

### Loading State

The component blocks duplicate submissions in the same submit turn. To keep the form locked during an async request, set the controlled `loading` prop to `true` synchronously in the `submit` handler and reset it to `false` when the request finishes. If the handler does not take over `loading`, the internal duplicate guard releases on the next Vue update cycle. When the form stays open and disabling its controls caused focus to drop, it returns to the submit button so the user can retry. The form respects focus the user moves elsewhere.

```vue
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { FeedbackForm } from 'brutx-ui-vue'

const DEMO_DELAY_MS = 1200
const loading = ref(false)
const success = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function handleSubmit() {
    loading.value = true
    success.value = false
    timer = setTimeout(() => {
        success.value = true
        loading.value = false
    }, DEMO_DELAY_MS)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
    <div @input="success = false">
        <FeedbackForm
            description="Use sample details. Submission is simulated locally."
            :loading="loading"
            @submit="handleSubmit"
        />
        <p role="status">{{ success ? 'Local submission complete.' : '' }}</p>
    </div>
</template>
```

### Success State

Set `success` to `true` to replace the form with the `Result` success state, displaying a success title, description, and confirm button. Clicking the confirm button triggers the `success-confirm` event; the caller decides the follow-up behavior (e.g., resetting the form, navigating away).

```vue
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { FeedbackForm } from 'brutx-ui-vue'

const DEMO_DELAY_MS = 1200
const loading = ref(false)
const success = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function handleSubmit() {
    loading.value = true
    success.value = false
    timer = setTimeout(() => {
        success.value = true
        loading.value = false
    }, DEMO_DELAY_MS)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
    <div @input="success = false">
        <FeedbackForm
            description="Use sample details. Submission is simulated locally."
            :loading="loading"
            :success="success"
            success-title="Demo submission complete"
            success-description="You can write another message."
            success-confirm-text="Write another"
            @success-confirm="success = false"
            @submit="handleSubmit"
        />
    </div>
</template>
```

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `string` | locale: `feedbackForm.defaultTitle` | Form title |
| `description` | `string` | locale: `feedbackForm.defaultDescription` | Form description text |
| `submitText` | `string` | locale: `feedbackForm.defaultSubmitText` | Submit button text |
| `loading` | `boolean` | `false` | Whether in loading state |
| `success` | `boolean` | `false` | Whether to show the success card |
| `successTitle` | `string` | locale: `feedbackForm.successTitle` | Success state title |
| `successDescription` | `string` | locale: `feedbackForm.successDescription` | Success state description text |
| `successConfirmText` | `string` | locale: `feedbackForm.successConfirmText` | Success state confirm button text |
| `iconSize` | `IconSize` | `'md'` | Icon size |
| `class` | `string` | — | Custom CSS class |

## Events

| Event | Parameters | Description |
| --- | --- | --- |
| `submit` | `[{ name: string; email: string; subject: string; message: string }]` | Emitted on form submission, carrying the form data |
| `success-confirm` | `[]` | Emitted when the success card confirm button is clicked |

## Slots

| Slot | Scope | Description |
| --- | --- | --- |
| `header` | — | Replace/extend the block header |
| `default` | — | Replace the block main content (including the form) |
| `footer` | — | Replace/extend the block footer |

## Accessibility

- All form fields use semantic `<label>` associations, ensuring screen readers can correctly identify them.
- The submit controls are disabled while `loading`; the component also blocks duplicate submissions in the same submit turn.
- The success card provides a confirm button with keyboard navigation and focus management support.
