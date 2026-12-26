---
title: Auth Card 认证卡片
description: 新粗野主义风格的认证卡片，包含社交登录按钮、邮箱/密码表单和忘记密码链接。
---

# Auth Card 认证卡片

新粗野主义风格的认证卡片，包含社交登录按钮、邮箱/密码表单和忘记密码链接。提交时校验邮箱和密码，并聚焦首个需要修改的字段。

## 预览

<ComponentPreview>
  <AuthCardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="auth-card" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { AuthCard } from 'brutx-ui-vue'

const result = ref('')
</script>

<template>
    <div @input="result = ''">
        <AuthCard
            description="请使用虚构信息，示例仅在本地运行。"
            @login-submit="result = '登录表单验证通过。'"
            @forgot-password="result = '已选择重设密码。'"
            @google-click="result = '已选择使用 Google 登录。'"
            @github-click="result = '已选择使用 GitHub 登录。'"
            @register-click="result = '已选择创建账户。'"
        />
        <p role="status">{{ result }}</p>
    </div>
</template>
```

## 数据类型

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

| 属性 | 类型 | 默认值 | 说明 |
| ---- | ---- | ------ | ---- |
| `title` | `string` | locale: `authCard.welcomeBack` | 卡片标题 |
| `description` | `string` | locale: `authCard.signInToContinue` | 卡片描述 |
| `texts` | `AuthCardTexts` | `{}` | 自定义文本 |
| `submitting` | `boolean` | `false` | 异步提交期间置 `true`：禁用提交/社交登录按钮并防止重复触发 |
| `passwordMinLength` | `number` | `6` | 密码最小长度，与后端策略不一致时覆盖 |
| `iconSize` | `IconSize` | `'md'` | 图标尺寸 |
| `class` | `string` | — | 自定义样式类 |

## 事件

| 事件 | 参数 | 说明 |
| ---- | ---- | ---- |
| `loginSubmit` | `{ email: string, password: string }` | 登录表单提交时触发 |
| `forgotPassword` | — | 点击忘记密码链接时触发 |
| `googleClick` | — | 点击 Google 登录按钮时触发 |
| `githubClick` | — | 点击 GitHub 登录按钮时触发 |
| `registerClick` | — | 点击注册链接时触发 |

> **安全约束**：`login-submit` 载荷携带明文密码，调用方必须仅在 HTTPS 下提交，且不得将该 payload 打印到日志、埋点或开发工具中。

## 可访问性

- **键盘操作**：支持 `Tab` 在输入框和按钮间导航，`Enter` 提交表单
- **ARIA 属性**：使用 `useId()` 为邮箱和密码输入框生成唯一 ID，与 `<label>` 正确关联
- **焦点管理**：邮箱和密码字段通过 `v-model` 实现双向绑定
