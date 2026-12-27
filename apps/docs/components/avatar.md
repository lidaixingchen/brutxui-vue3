---
title: Avatar 头像
description: 头像组件，支持图片、回退文字以及多种形状和尺寸的粗野主义边框。
---

# Avatar 头像

头像用粗边框区分图像和背景。图片缺失时显示姓名缩写或图标，也可以加上在线状态和工牌吊孔。

## 预览

<ComponentPreview>
  <AvatarDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="avatar" />

## 用法

```vue
<script setup lang="ts">
import { Avatar, AvatarImage, AvatarFallback } from 'brutx-ui-vue/avatar'

const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="white"/><circle cx="12" cy="8" r="5"/><path d="M2 24a10 10 0 0 1 20 0"/></svg>'
const portrait = 'data:image/svg+xml,' + encodeURIComponent(mark)
</script>

<template>
    <Avatar size="lg" variant="accent">
        <AvatarImage :src="portrait" alt="林青" />
        <AvatarFallback>林青</AvatarFallback>
    </Avatar>
</template>
```

### 回退行为

`AvatarFallback` 在图片加载中、地址为空、加载失败或图片被移除时显示。`delay-ms` 可延迟首次显示，省略或传入零时立即显示。文字建议使用一到两个字，较长内容会以省略号收尾。

```vue
<script setup lang="ts">
import { Avatar, AvatarImage, AvatarFallback } from 'brutx-ui-vue/avatar'

const portrait = ''
</script>

<template>
    <Avatar variant="secondary">
        <AvatarImage :src="portrait" alt="林青" />
        <AvatarFallback :delay-ms="0">林青</AvatarFallback>
    </Avatar>
</template>
```

### 状态指示

状态标识位于下方的行末侧。文字方向为 RTL 时会移到左下角。

| 状态 | 图形 | 含义 |
| --- | --- | --- |
| `online` | ✓ | 在线 |
| `offline` | − | 离线 |
| `busy` | × | 忙碌 |
| `none` | — | 隐藏标识，默认值 |

```vue
<script setup lang="ts">
import { Avatar, AvatarFallback } from 'brutx-ui-vue/avatar'

const people = [
    { name: '林青', status: 'online' },
    { name: '江禾', status: 'offline' },
    { name: '陆遥', status: 'busy' },
] as const
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Avatar v-for="person in people" :key="person.name" :status="person.status" lanyard>
            <AvatarFallback>{{ person.name }}</AvatarFallback>
        </Avatar>
    </div>
</template>
```

## 变体

控制头像根容器与 `AvatarFallback` 的背景色，通过 provide/inject 下发给子组件。

| 变体 | 根容器背景 | 回退背景 |
| --- | --- | --- |
| `default` | `bg-brutal-muted/20` | `bg-brutal-muted` |
| `primary` | `bg-brutal-primary/20` | `bg-brutal-primary` |
| `secondary` | `bg-brutal-secondary/20` | `bg-brutal-secondary` |
| `accent` | `bg-brutal-accent/20` | `bg-brutal-accent` |

```vue
<script setup lang="ts">
import { Avatar, AvatarFallback } from 'brutx-ui-vue/avatar'

const variants = ['default', 'primary', 'secondary', 'accent'] as const
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Avatar v-for="variant in variants" :key="variant" :variant="variant" size="lg">
            <AvatarFallback>林青</AvatarFallback>
        </Avatar>
    </div>
</template>
```

## 尺寸

尺寸决定头像方框的边长。吊孔在上方、状态标识在下方和行末侧占用额外空间。排列多个头像时，请让外框参与布局。

| 尺寸 | 边长 |
| --- | --- |
| `sm` | 2 rem |
| `default` | 2.5 rem |
| `lg` | 3.5 rem |
| `xl` | 5 rem |

### 形状

| 形状 | 说明 |
| --- | --- |
| `square` | 无圆角（默认） |
| `rounded` | 使用 `--brutal-radius` 令牌 |

```vue
<script setup lang="ts">
import { Avatar, AvatarFallback } from 'brutx-ui-vue/avatar'
</script>

<template>
    <Avatar size="lg" shape="rounded" class="[--brutal-radius:--spacing(2)]">
        <AvatarFallback>林青</AvatarFallback>
    </Avatar>
</template>
```

## 子组件

| 组件 | 说明 |
| --- | --- |
| `Avatar` | 根容器，提供尺寸、形状、变体和状态上下文 |
| `AvatarImage` | 头像图片，加载失败时自动隐藏 |
| `AvatarFallback` | 回退内容，图片不可见时自动显示 |

## API 参考

<span id="avatar"></span>
<span id="avatarimage"></span>
<span id="avatarfallback"></span>
<span id="插槽"></span>
<span id="avatar-插槽"></span>
<span id="avatarfallback-插槽"></span>

<ComponentApi name="avatar" />

## 可访问性

- 头像单独传达身份时，用 `alt` 提供姓名。如果旁边已有姓名，可以传入 `alt=""`，并给回退缩写设置 `aria-hidden="true"`。
- 状态标识结合图形和颜色。`role="status"` 中的本地化文本随状态更新。
