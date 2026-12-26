---
title: ColorModeSwitcher 颜色模式切换
description: 颜色模式切换组件，支持 icon、button、select 三种显示模式，可在 light / dark / system 之间切换。
---

# ColorModeSwitcher 颜色模式切换

新粗野主义风格的颜色模式切换组件，基于 `useTheme()` 组合式函数，提供三种显示模式。

## 预览

<ComponentPreview>
    <ColorModeSwitcherDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="color-mode-switcher" />

## 用法

### 图标模式（默认）

点击图标在 light / dark / system 之间循环切换。下例从 npm 包导入组件。CLI 源码安装时，从项目内的组件入口导入。

```vue
<script setup>
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher />
</template>
```

### 按钮模式

显示图标和文字标签的组合按钮，点击循环切换。

```vue
<script setup lang="ts">
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher display="button" />
</template>
```

### 下拉选择模式

基于 `Select` 组件的下拉选择器，可直接选择目标模式。

```vue
<script setup lang="ts">
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher display="select" />
</template>
```

### 隐藏 system 选项

通过 `showSystem` 属性控制是否显示 "system" 选项。当设为 `false` 时，循环切换将仅在 light / dark 之间进行。

```vue
<script setup lang="ts">
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher :show-system="false" />
</template>
```

当前偏好为跟随系统且 `showSystem` 为 false 时，控件显示系统实际使用的亮色或暗色。点击后切换到另一种模式。

## 变体

| 变体 | 说明 |
|------|------|
| `icon` | 图标模式，仅显示当前模式对应的图标 |
| `button` | 按钮模式，显示图标和文字标签的组合按钮 |
| `select` | 下拉选择模式，基于 Select 组件的下拉选择器 |

## 组合式函数

`ColorModeSwitcher` 通过 `useTheme()` 读取并切换颜色模式。

- **npm 包安装**可使用 `app.use(BrutxUIPlugin, { theme: { defaultColorMode: 'dark' } })`，也可在祖先组件的 setup 中调用 npm 包提供的 `provideTheme()`。
- **CLI 源码安装**在祖先组件的 setup 中调用本地 `useTheme.ts` 导出的 `provideTheme()`。源码和 npm 包各自提供主题实例，组件从同一安装来源读取配置。

```vue
<!-- App.vue（CLI 默认别名） -->
<script setup lang="ts">
import { ColorModeSwitcher } from '@/components/ui/color-mode-switcher'
import { provideTheme } from '@/components/brutx/shared/hooks/useTheme'

provideTheme({ defaultColorMode: 'dark' })
</script>

<template>
    <ColorModeSwitcher />
</template>
```

`brutx-vue init` 默认把共享模块放在 `@/components/brutx/shared`。使用自定义路径时，请根据 `components.json` 中的 `sharedBase` 导入其下的 `hooks/useTheme.ts`。

未提供主题时，同一应用内的组件共用后备实例，浏览器中脱离 Vue 组件上下文的调用共用浏览器后备实例。测试隔离或热更新时，npm 包的 `destroyBrutxUI()` 清理该包的后备状态、共享音频运行时和命令式浮层。源码安装的主题后备实例由本地 `useTheme.ts` 的 `destroyFallback()` 清理。由插件或 `provideTheme()` 创建的主题随应用或提供者卸载销毁。

颜色模式会持久化到 `localStorage`（键名 `brutx-color-mode`）。当选择 `system` 时，将跟随系统偏好设置，并监听 `prefers-color-scheme` 媒体查询的变化。

## API 参考

<ComponentApi name="color-mode-switcher" />

## 可访问性

- **键盘操作**：支持 `Enter` / `Space` 触发切换
- **ARIA 属性**：图标按钮包含当前模式的文本描述
