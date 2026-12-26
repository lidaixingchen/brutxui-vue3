---
title: Auth Card
description: Neo-Brutalist authentication card with social login buttons, email/password form, and forgot password link.
translated: true
---

# Auth Card

A Neo-Brutalist authentication card featuring social login buttons, an email/password form, and a forgot password link. On submit, the card checks the email address and password and focuses the first invalid field.

## Demo

<ComponentPreview>
  <AuthCardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="auth-card" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { AuthCard } from 'brutx-ui-vue'

const result = ref('')
</script>

<template>
    <div @input="result = ''">
        <AuthCard
            description="Use sample details. This demo runs locally."
            @login-submit="result = 'The sign-in form is valid.'"
            @forgot-password="result = 'Password reset selected.'"
            @google-click="result = 'Google sign-in selected.'"
            @github-click="result = 'GitHub sign-in selected.'"
            @register-click="result = 'Create account selected.'"
        />
        <p role="status">{{ result }}</p>
    </div>
</template>
```

## Data Types

```ts
interface AuthCardTexts {
    welcomeBack?: string
    signInToContinue?: string
    google?: string
    github?: string
    orEmailLogin?: string
    email?: string
    password?: string
    forgotPassword?: string
    signIn?: string
    noAccount?: string
    register?: string
}
```

## Props

### AuthCard

| Prop | Type | Default | Description |
| ---- | ---- | ------ | ---- |
| `title` | `string` | locale: `authCard.welcomeBack` | Card title |
| `description` | `string` | locale: `authCard.signInToContinue` | Card description |
| `texts` | `AuthCardTexts` | `{}` | Custom text overrides |
| `submitting` | `boolean` | `false` | Set to `true` during async submission: disables submit/social buttons and prevents duplicate triggers |
| `passwordMinLength` | `number` | `6` | Minimum password length; override when it differs from your backend policy |
| `iconSize` | `IconSize` | `'md'` | Icon size |
| `class` | `string` | — | Custom CSS class |

## Events

| Event | Parameters | Description |
| ---- | ---- | ---- |
| `loginSubmit` | `{ email: string, password: string }` | Emitted when the login form is submitted |
| `forgotPassword` | — | Emitted when the forgot password link is clicked |
| `googleClick` | — | Emitted when the Google login button is clicked |
| `githubClick` | — | Emitted when the GitHub login button is clicked |
| `registerClick` | — | Emitted when the registration link is clicked |

> **Security constraint**: the `login-submit` payload carries a plaintext password. Submit only over HTTPS, and never log this payload or send it to analytics or devtools.

## Accessibility

- **Keyboard**: Supports `Tab` to navigate between inputs and buttons, `Enter` to submit the form
- **ARIA**: Uses `useId()` to generate unique IDs for email and password inputs, correctly associated with `<label>` elements
- **Focus Management**: Email and password fields use `v-model` for two-way binding
