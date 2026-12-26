---
title: Dashboard Shell 仪表盘框架
description: 新粗野主义风格的仪表盘布局，包含可折叠侧边栏、顶部栏和主内容区域。
---

# Dashboard Shell 仪表盘框架

新粗野主义风格的仪表盘布局，包含可折叠侧边栏、顶部栏和主内容区域。提供左侧边栏、顶部导航和响应式内容区域。

## 预览

<ComponentPreview>
  <DashboardShellDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="dashboard-shell" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, DashboardShell } from 'brutx-ui-vue'

const pages = ['概览', '分析', '设置']
const current = ref(pages[0])
const signedIn = ref(true)
</script>

<template>
    <DashboardShell v-if="signedIn" user-email="user@example.com" @sign-out="signedIn = false">
        <template #sidebar="{ close }">
            <Button
                v-for="page in pages"
                :key="page"
                type="button"
                :variant="current === page ? 'primary' : 'ghost'"
                :aria-current="current === page ? 'page' : undefined"
                @click="current = page; close()"
            >
                {{ page }}
            </Button>
        </template>
        <template #header>{{ current }}</template>
        <p role="status">当前页面 {{ current }}</p>
    </DashboardShell>
    <Button v-else type="button" @click="signedIn = true">重新登录</Button>
</template>
```

## Props

### DashboardShell

| 属性 | 类型 | 默认值 | 说明 |
| ---- | ---- | ------ | ---- |
| `userEmail` | `string` | — | 用户邮箱 |
| `iconSize` | `IconSize` | `md` | 导航图标尺寸 |
| `class` | `string` | — | 自定义样式类 |

## 事件

| 事件 | 参数 | 说明 |
| ---- | ---- | ---- |
| `signOut` | — | 点击退出按钮时触发 |

## 插槽

| 插槽 | 作用域 | 说明 |
| ---- | ---- | ---- |
| `sidebar` | `{ close: () => void }` | 侧栏导航内容。选定目标后调用 close() 可收起移动端抽屉。 |
| `header` | — | 顶部栏中的内容 |
| `default` | — | 主内容区域 |

## 可访问性

- **键盘操作**：支持 `Tab` 在导航项间导航，`Escape` 关闭移动端菜单
- **ARIA 属性**：汉堡菜单按钮使用 `aria-expanded` 指示菜单状态
- **焦点管理**：移动端菜单打开时焦点锁定在侧边栏内
