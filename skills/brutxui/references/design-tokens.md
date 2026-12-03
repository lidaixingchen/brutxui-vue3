# BrutxUI 设计令牌与主题参考

本文件包含完整的 CSS 变量定义、主题预设说明、暗色模式支持和国际化 API。当需要自定义主题、查看设计令牌或配置多语言时读取此文件。

## 目录

- [CSS 变量](#css-变量)
- [Tailwind 工具类](#tailwind-工具类)
- [主题预设](#主题预设)
- [暗色模式](#暗色模式)
- [useTheme 组合式函数](#usetheme-组合式函数)
- [国际化](#国际化)

---

## CSS 变量

BrutxUI 使用 CSS 自定义属性定义设计令牌，便于主题切换和自定义：

| 令牌 | 亮色模式 | 暗色模式 | 用途 |
| --- | --- | --- | --- |
| `--brutal-border-width` | `3px` | `3px` | 边框粗细 |
| `--brutal-border-color` | `#000000` | `#ffffff` | 边框颜色 |
| `--brutal-shadow-offset-x` | `4px` | `4px` | 阴影水平偏移 |
| `--brutal-shadow-offset-y` | `4px` | `4px` | 阴影垂直偏移 |
| `--brutal-shadow-color` | `#000000` | `#ffffff` | 阴影颜色 |
| `--brutal-radius` | `0px` | `0px` | 圆角 |
| `--brutal-bg` | `#ffffff` | `#141414` | 背景颜色 |
| `--brutal-fg` | `#000000` | `#ffffff` | 前景（文本）颜色 |
| `--brutal-primary` | `#FF6B6B` | `#FF6B6B` | 主色（珊瑚红） |
| `--brutal-primary-foreground` | `#000000` | `#000000` | 主色前景色 |
| `--brutal-secondary` | `#4ECDC4` | `#4ECDC4` | 辅助色（薄荷青） |
| `--brutal-secondary-foreground` | `#000000` | `#000000` | 辅助色前景色 |
| `--brutal-accent` | `#FFE66D` | `#FFE66D` | 强调色（黄色） |
| `--brutal-accent-foreground` | `#000000` | `#000000` | 强调色前景色 |
| `--brutal-destructive` | `#EF476F` | `#EF476F` | 危险/错误颜色 |
| `--brutal-destructive-foreground` | `#000000` | `#000000` | 危险色前景色 |
| `--brutal-success` | `#7FB069` | `#7FB069` | 成功颜色 |
| `--brutal-success-foreground` | `#000000` | `#000000` | 成功色前景色 |
| `--brutal-info` | `#4A90D9` | `#3B82F6` | 信息颜色 |
| `--brutal-info-foreground` | `#000000` | `#000000` | 信息色前景色 |
| `--brutal-muted` | `#f3f4f6` | `#1e1e1e` | 柔和背景 |
| `--brutal-muted-foreground` | `#4B5563` | `#9CA3AF` | 柔和文本颜色 |
| `--brutal-ring` | `#000000` | `#ffffff` | 焦点环颜色 |
| `--brutal-status-success` | `#22c55e` | `#22c55e` | 状态指示色（成功） |
| `--brutal-status-warning` | `#FFE66D` | `#FFE66D` | 状态指示色（警告） |
| `--brutal-status-info` | `#3b82f6` | `#3b82f6` | 状态指示色（信息） |
| `--brutal-status-error` | `#EF476F` | `#EF476F` | 状态指示色（错误） |
| `--brutal-overlay` | `rgba(0, 0, 0, 0.5)` | `rgba(0, 0, 0, 0.7)` | 遮罩背景 |
| `--brutal-overlay-subtle` | `rgba(0, 0, 0, 0.05)` | `rgba(255, 255, 255, 0.05)` | 微妙遮罩叠色 |
| `--brutal-placeholder` | `#9CA3AF` | `#6B7280` | 占位符文本颜色 |
| `--brutal-black` | `#000000` | `#000000` | 品牌黑 |
| `--brutal-yellow` | `#FFE66D` | `#FFE66D` | 品牌黄 |
| `--z-index-dropdown` | `1000` | `1000` | 下拉菜单、选择器层级 |
| `--z-index-sticky` | `1100` | `1100` | 吸顶与吸底栏层级 |
| `--z-index-dialog` | `2000` | `2000` | 对话框、抽屉、MessageBox 层级 |
| `--z-index-popover` | `5000` | `5000` | 气泡浮层、颜色选择器层级 |
| `--z-index-tooltip` | `6000` | `6000` | 工具提示层级 |
| `--z-index-loading` | `9200` | `9200` | 全局/局部 Loading 指示器层级 |
| `--z-index-toast` | `10010` | `10010` | 通知消息容器层级 |
| `--brutal-primary-subtle` | `color-mix(...)` | `color-mix(...)` | 主色浅色衍生背景 |
| `--brutal-secondary-subtle` | `color-mix(...)` | `color-mix(...)` | 辅助色浅色衍生背景 |
| `--brutal-accent-subtle` | `color-mix(...)` | `color-mix(...)` | 强调色浅色衍生背景 |
| `--brutal-destructive-subtle` | `color-mix(...)` | `color-mix(...)` | 危险色浅色衍生背景 |
| `--brutal-success-subtle` | `color-mix(...)` | `color-mix(...)` | 成功色浅色衍生背景 |
| `--brutal-info-subtle` | `color-mix(...)` | `color-mix(...)` | 信息色浅色衍生背景 |
| `--ease-brutal-snap` | `cubic-bezier(0.16, 1, 0.3, 1)` | `cubic-bezier(0.16, 1, 0.3, 1)` | 机械快速定位缓动曲线 |
| `--ease-brutal-bounce` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | 机械弹性回弹缓动曲线 |


### 自定义主题

通过覆盖 CSS 变量实现自定义主题：

```css
/* 全局自定义 */
:root {
  --brutal-primary: #8B5CF6;     /* 改为紫色 */
  --brutal-secondary: #06B6D4;   /* 改为青色 */
  --brutal-accent: #f59e0b;      /* 改为琥珀色 */
  --brutal-border-width: 4px;    /* 更粗的边框 */
  --brutal-shadow-offset-x: 6px; /* 更大的阴影 */
  --brutal-shadow-offset-y: 6px;
}
```

#### Tailwind CSS v4.x 集成与自定义主题

对于采用 Tailwind CSS 4.x 构建的外部业务项目，请使用 `@theme` 指令进行主题变量映射或继承。

##### 1. 业务项目中绑定库的 CSS 变量
在业务项目的全局 CSS 文件中，可以通过 `@theme` 指令将库的 CSS 变量注册到业务的 Tailwind 主题系统里，确保自动补全与编译正常：

```css
@import "tailwindcss";
@import "brutx-ui-vue/styles.css"; /* 引入 BrutxUI 基础样式 */

@theme {
  /* 注册或覆盖业务的 primary 颜色，直接关联到 BrutxUI 的 CSS 变量 */
  --color-primary: var(--brutal-primary);
  --color-secondary: var(--brutal-secondary);
  --color-accent: var(--brutal-accent);
  
  /* 映射粗野主义特有样式 */
  --border-width-brutal: var(--brutal-border-width);
  --shadow-brutal: var(--brutal-shadow-offset-x) var(--brutal-shadow-offset-y) 0px var(--brutal-shadow-color);
}
```

这样在业务代码里即可直接使用 `bg-primary`、`border-brutal` 或 `shadow-brutal` 类名，实现与 BrutxUI 高度统一的设计表现。

##### 2. 在业务中动态覆盖变量
如果需要在不同的页面或局部作用域切换不同的粗野主义配色，可利用局部 CSS 变量重写（无需重新构建 Tailwind）：

```css
/* 业务项目某个特定展示区块 */
.marketing-zone {
  --brutal-primary: #a855f7;   /* 将该区域的主色变更为紫色 */
  --brutal-accent: #f43f5e;    /* 将强调色变更为粉红 */
}
```

##### 3. 局部自定义

```css
/* 局部自定义 */
.sidebar {
  --brutal-primary: #8B5CF6;
  --brutal-border-width: 2px;
}
```

```vue
<template>
  <div class="my-brand">
    <Button variant="primary">自定义主题按钮</Button>
  </div>
</template>
```

如果用户想先可视化调参，使用 docs 的“主题实验室”（`/guide/theme-playground`）。它基于 `classic`、`pastel`、`mono` 调节 token，提供产品预览、组件矩阵、对比度检查和 token 覆盖率，并生成可复制的 `.theme-custom` CSS：

```html
<div class="theme-custom">
  <!-- Your app -->
</div>
```

主题实验室只生成 CSS 变量，不扩展 `useTheme()` 的内置主题类型。

---

## Tailwind 工具类

### 边框

```vue
<div class="border-3 border-brutal rounded-brutal">
```

| 类名 | 映射到 |
| --- | --- |
| `border-3` | `border-width: var(--brutal-border-width)` |
| `border-brutal` | `border-color: var(--brutal-border-color)` |
| `border-brutal-dashed` | `border-style: dashed; border-color: var(--brutal-border-color)` |
| `rounded-brutal` | `border-radius: var(--brutal-radius)` |

### 阴影

```vue
<div class="shadow-brutal">          <!-- 标准阴影（4px 4px） -->
<div class="shadow-brutal-sm">       <!-- 小阴影（2px 2px） -->
<div class="shadow-brutal-lg">       <!-- 大阴影（6px 6px） -->
<div class="shadow-brutal-xl">       <!-- 超大阴影（8px 8px） -->
<div class="shadow-brutal-primary">  <!-- 主色阴影 -->
<div class="shadow-brutal-secondary"> <!-- 辅助色阴影 -->
<div class="shadow-brutal-destructive"> <!-- 危险态半透明红阴影（30% 透明） -->
```

| 类名 | 偏移量 |
| --- | --- |
| `shadow-brutal` | 4px 4px |
| `shadow-brutal-sm` | 2px 2px |
| `shadow-brutal-lg` | 6px 6px |
| `shadow-brutal-xl` | 8px 8px |
| `shadow-brutal-primary` | 使用 `--brutal-primary` 颜色 |
| `shadow-brutal-secondary` | 使用 `--brutal-secondary` 颜色 |
| `shadow-brutal-destructive` | 使用 `--brutal-destructive` 30% 透明 color-mix |

> 注意：所有阴影都是硬偏移（无模糊），这是新粗野主义的核心视觉特征。

### 颜色

```vue
<!-- 背景色 + 文字色 -->
<div class="bg-brutal-bg text-brutal-fg">           <!-- 白底黑字 -->
<div class="bg-brutal-primary text-brutal-primary-foreground">       <!-- 珊瑚红 -->
<div class="bg-brutal-secondary text-brutal-secondary-foreground">     <!-- 薄荷青 -->
<div class="bg-brutal-accent text-brutal-accent-foreground">        <!-- 黄色 -->
<div class="bg-brutal-destructive text-brutal-destructive-foreground">   <!-- 危险红 -->
<div class="bg-brutal-success text-brutal-success-foreground">       <!-- 成功绿 -->
<div class="bg-brutal-info text-brutal-info-foreground">          <!-- 信息蓝 -->
<div class="bg-brutal-muted text-brutal-fg">         <!-- 柔和灰 -->
<div class="text-brutal-muted-foreground">           <!-- 柔和文本 -->
<div class="text-brutal-placeholder">                <!-- 占位符文本 -->
<div class="bg-brutal-status-success text-brutal-status-success-foreground">   <!-- 状态成功 -->
<div class="bg-brutal-status-warning text-brutal-status-warning-foreground">   <!-- 状态警告 -->
<div class="bg-brutal-status-info text-brutal-status-info-foreground">   <!-- 状态信息 -->
<div class="bg-brutal-status-error text-brutal-status-error-foreground">   <!-- 状态错误 -->
```

> 注意：焦点指示用 ring（`focus-visible:ring-2 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden`，即 `FOCUS_RING_CLASSES`）。前景色一律随 `*-foreground` 令牌，禁止 `text-white`/`text-black` 硬编码。

### 层级（Z-Index）

```vue
<!-- 全局 5 级层级语义类 -->
<div class="z-dropdown">    <!-- 下拉菜单 / 选择器 (1000) -->
<div class="z-sticky">      <!-- 吸顶导航 / 栏目 (1100) -->
<div class="z-dialog">      <!-- 对话框 / 抽屉 / 遮罩 (2000) -->
<div class="z-popover">     <!-- 气泡弹层 / 颜色选择器 (5000) -->
<div class="z-tooltip">     <!-- 工具提示 (6000) -->
<div class="z-loading">     <!-- 加载遮罩指示 (9200) -->
<div class="z-toast">       <!-- 全局通知容器 (10010) -->
```

> 注意：严禁使用 `z-50` 或 `z-[9999]` 等硬编码值。全库 `cn()` 函数通过 `classGroups.z` 已注册全部语义 Z-Index 类名，外部传入自定义层级时支持确定性去重覆盖。

### 交互效果

```vue
<!-- 悬停：阴影增大 + 微偏移 -->
<button class="hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5">

<!-- 按压：斜向盖影（位移=阴影偏移）+ 阴影消失 -->
<button class="active:translate-x-[var(--brutal-shadow-offset-x,4px)] active:translate-y-[var(--brutal-shadow-offset-y,4px)] active:shadow-none">

<!-- 完整交互效果（推荐用于所有可点击元素） -->
<button class="hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[var(--brutal-shadow-offset-x,4px)] active:translate-y-[var(--brutal-shadow-offset-y,4px)] active:shadow-none">
```

---

## 主题预设

BrutxUI 提供三个内置主题预设，通过 CSS 类名切换：

### theme-classic（默认）

经典粗野主义风格，深黑阴影、霓虹强调色、锐利直角。

```vue
<div class="theme-classic">
  <Button variant="primary">经典风格</Button>
</div>
```

特征：
- 纯黑阴影（`#000000`）
- 霓虹感的强调色（珊瑚红、薄荷青、黄色）
- 0px 圆角（完全直角）
- 3px 边框

### theme-pastel

柔和新粗野风格，降低对比度，增加圆角。

```vue
<div class="theme-pastel">
  <Button variant="primary">柔和风格</Button>
</div>
```

特征：
- 较轻的阴影对比度
- 8px 圆角
- 柔和的色彩变体（粉紫、薄荷绿、米黄）
- 2px 边框

### theme-mono

纯粹单色风格，灰度色彩、更粗线条。

```vue
<div class="theme-mono">
  <Button variant="primary">单色风格</Button>
</div>
```

特征：
- 灰度色彩方案
- 4px 边框（更粗）
- 更强的黑白对比
- 0px 圆角

### theme-warm

暖色粗野主义风格，融合原始感与温暖视觉体验，橙色、棕色、米色、奶油色为主色调，轻微圆角软化硬朗感。

```vue
<div class="theme-warm">
  <Button variant="primary">暖色风格</Button>
</div>
```

特征：
- 3px 边框
- 4px 阴影
- 4px 圆角（轻微圆角软化硬朗感）
- 暖色调（橙色 `#E8722A`、棕色 `#8B6F47`、米色 `#F5EDE3`、奶油色 `#FFF8F0`）

```css
.theme-warm {
    --brutal-border-width: 3px;
    --brutal-border-color: #5C3D2E;
    --brutal-shadow-offset-x: 4px;
    --brutal-shadow-offset-y: 4px;
    --brutal-shadow-color: #5C3D2E;
    --brutal-radius: 4px;
    --brutal-bg: #FFF8F0;
    --brutal-fg: #2D1810;
    --brutal-primary: #E8722A;
    --brutal-secondary: #8B6F47;
    --brutal-accent: #F2C078;
    --brutal-destructive: #C0392B;
    --brutal-success: #7B8B3A;
    --brutal-muted: #F5EDE3;
    --brutal-muted-foreground: #6B5B4F;
    --brutal-ring: #E8722A;
    --brutal-info: #D4956A;
    --brutal-overlay: rgba(45, 24, 16, 0.5);
    --brutal-placeholder: #B8A898;
}
.dark .theme-warm, .theme-warm.dark {
    --brutal-border-color: #C4A882;
    --brutal-shadow-color: #C4A882;
    --brutal-bg: #1A1410;
    --brutal-fg: #F5E6D3;
    --brutal-primary: #F59E4C;
    --brutal-secondary: #B8956A;
    --brutal-accent: #FFD89B;
    --brutal-destructive: #E74C3C;
    --brutal-success: #A3B556;
    --brutal-muted: #2A2018;
    --brutal-muted-foreground: #B8A898;
    --brutal-ring: #F59E4C;
    --brutal-info: #E8B88A;
    --brutal-overlay: rgba(0, 0, 0, 0.7);
    --brutal-placeholder: #6B5B4F;
}
```

---

## 暗色模式

BrutxUI 通过 `.dark` 类支持暗色模式。当 `dark` 类被应用到 `<html>` 或 `<body>` 元素时，所有 CSS 变量会自动切换为暗色值。

```html
<html class="dark">
  <!-- 暗色模式生效 -->
</html>
```

主题预设也支持暗色模式：

- `.dark .theme-classic` 或 `.theme-classic.dark`
- `.dark .theme-pastel` 或 `.theme-pastel.dark`
- `.dark .theme-mono` 或 `.theme-mono.dark`

---

## useTheme 组合式函数

BrutxUI 提供了 `useTheme` 组合式函数，用于在运行时切换主题和暗色模式。

```typescript
import { useTheme } from 'brutx-ui-vue'

const { theme, colorMode, setTheme, toggleColorMode, applyColorMode, initTheme, setCustomVariable, removeCustomVariable } = useTheme()
```

### API

| 属性/方法 | 类型 | 说明 |
| --- | --- | --- |
| `theme` | `Readonly<Ref<ThemeName>>` | 当前主题（`classic`、`pastel`、`mono`、`warm`） |
| `colorMode` | `Readonly<Ref<ColorMode>>` | 颜色偏好（`light`、`dark`、`system`） |
| `resolvedColorMode` | `ComputedRef<ResolvedColorMode>` | 实际生效的亮色或暗色模式 |
| `setTheme(name)` | `(name: ThemeName) => void` | 切换目标容器的主题，全页主题同时保存偏好 |
| `toggleColorMode()` | `() => void` | 在亮色/暗色模式之间切换 |
| `applyColorMode(mode)` | `(mode: ColorMode) => void` | 设置指定的颜色模式 |
| `initTheme()` | `() => void` | 将主题状态应用到目标并开始监听系统配色 |
| `setCustomVariable(name, value)` | `(name: \`--${string}\`, value: string) => void` | 在当前目标运行时覆盖 CSS 变量 |
| `removeCustomVariable(name)` | `(name: \`--${string}\`) => void` | 释放对应 CSS 变量并恢复宿主声明 |

### 主题目标

单应用管理整页主题时，安装 `BrutxUIPlugin`，省略主题配置的 `target`，使用 `<html>` 和浏览器存储。页面嵌入多个应用时，为每个实例传入自己的挂载容器，例如 `app.use(BrutxUIPlugin, { theme: { target: container } })`。局部主题的偏好保存在对应实例的内存中。

组件子树用 `provideTheme({ target })` 和模板 ref 绑定容器。更换或清空 ref 时释放原目标，恢复宿主的主题类、颜色模式和内联变量。子树卸载时也会释放目标。

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { ColorModeSwitcher, provideTheme } from 'brutx-ui-vue'

const target = useTemplateRef<HTMLElement>('theme-scope')
provideTheme({ target, defaultTheme: 'classic', defaultColorMode: 'light' })
</script>

<template>
  <section ref="theme-scope">
    <ColorModeSwitcher />
    <slot />
  </section>
</template>
```

### SSR 主题初始化

用 `createSSRApp()` 创建应用，服务端和客户端安装同一配置的插件。

```typescript
import { createSSRApp, type Component } from 'vue'
import { BrutxUIPlugin, useTheme, type ThemeSnapshot } from 'brutx-ui-vue'

export function createThemedApp(root: Component, initialState: ThemeSnapshot) {
  const app = createSSRApp(root)
  app.use(BrutxUIPlugin, { theme: { initialization: 'manual', initialState } })
  return {
    app,
    initHydratedTheme: () => app.runWithContext(() => useTheme().initTheme()),
  }
}
```

服务端把同一份快照传给客户端。需要首帧主题时，在目标容器输出 `theme-${initialState.theme}` 类和 `data-brutx-color-mode` 属性，属性值取 `initialState.resolvedColorMode`。在客户端等使用该实例的水合边界全部完成后调用 `initHydratedTheme()`。局部 SSR 主题给 `provideTheme()` 传入相同的手动初始化配置和模板 ref，水合后在返回的主题实例上调用 `initTheme()`。

### 切换主题

在组件中切换主题和暗色模式：

```vue
<script setup lang="ts">
import { useTheme, Select, Button, type ThemeName } from 'brutx-ui-vue'

const { theme, resolvedColorMode, setTheme, toggleColorMode } = useTheme()

const themes = [
    { value: 'classic', label: '经典' },
    { value: 'pastel', label: '柔和' },
    { value: 'mono', label: '单色' },
    { value: 'warm', label: '暖色' },
] satisfies { value: ThemeName; label: string }[]

function handleThemeChange(value: string | undefined) {
    const selected = themes.find(preset => preset.value === value)
    if (selected) setTheme(selected.value)
}
</script>

<template>
  <Select :model-value="theme" :options="themes" aria-label="主题" @update:model-value="handleThemeChange" />
  <Button variant="default" size="sm" @click="toggleColorMode">
    {{ resolvedColorMode === 'dark' ? '亮色模式' : '暗色模式' }}
  </Button>
</template>
```



## 国际化

BrutxUI 内置轻量多语言支持，**默认语言为中文（zh-CN）**，同时提供英文（en）语言包。无需安装 `vue-i18n`，开箱即用。

### 优先级链

```
组件 props > 最近提供的 locale > 该提供者的 fallbackLocale > 默认中文（zh-CN）
```

### 全局切换语言

通过 `BrutxUIPlugin` 的 `locale` 选项切换：

```typescript
import { createApp } from 'vue'
import { BrutxUIPlugin, en } from 'brutx-ui-vue'

const app = createApp(App)
app.use(BrutxUIPlugin, { locale: en })
app.mount('#app')
```

locale 支持响应式值，切换时组件自动更新：

```typescript
import { ref, computed } from 'vue'
import { BrutxUIPlugin, zhCN, en } from 'brutx-ui-vue'

const isEnglish = ref(false)
const locale = computed(() => isEnglish.value ? en : zhCN)
app.use(BrutxUIPlugin, { locale })
```

### 局部子树覆盖

在祖先组件调用 `provideLocale` 为子树设置语言。需要指定缺失文案的后备语言时，传入 `{ locale, fallbackLocale }`。

```vue
<script setup>
import { provideLocale, en } from 'brutx-ui-vue'

provideLocale(en)
</script>
```

### 通过 props 或 texts 覆盖

props 优先级最高，可以覆盖任何 locale 文本：

```vue
<!-- 单个 prop 覆盖 -->
<CommandInput placeholder="自定义搜索..." />

<!-- texts prop 批量覆盖（适用于 AuthCard 等大量文本组件） -->
<AuthCard :texts="{
    google: '使用 Google 登录',
    github: '使用 GitHub 登录',
    signIn: '登 录',
}" />
```

### 自定义语言包

```typescript
import { zhCN, mergeLocale } from 'brutx-ui-vue/locales'

// 部分覆盖
const customLocale = mergeLocale(zhCN, {
    command: { placeholder: '请输入...' },
})
app.use(BrutxUIPlugin, { locale: customLocale })
```

### API 参考

| API | 说明 |
|-----|------|
| `BrutxUIPlugin` | Vue 插件，用于全局配置 locale：`app.use(BrutxUIPlugin, { locale: en })` |
| `provideLocale(locale)` | 在组件子树内注入 locale 配置 |
| `mergeLocale(base, override)` | 深合并语言包，用于部分覆盖 |
| `zhCN` | 简体中文语言包（默认） |
| `en` | 英文语言包 |

### 与 vue-i18n 共存

```typescript
import { watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { provideLocale, zhCN, en } from 'brutx-ui-vue'

const LOCALE_MAP = { 'zh-CN': zhCN, en }

const { locale } = useI18n()
provideLocale(computed(() => LOCALE_MAP[locale.value] ?? zhCN))
```

### 最佳实践 (使用 i18n)

1. **库组件文案覆写**：若想覆盖 BrutxUI 组件的内部默认文案（例如分页按钮文本或输入框占位符），建议通过全局插件配置 `locale` 或局部 `provideLocale` 来注入自定义语言包，而非直接修改组件源码。
2. **多语言状态共存**：如果您的项目使用 `vue-i18n` 进行全局国际化管理，建议通过 `provideLocale(computed(...))` 将您的 `vue-i18n` 状态与库的组件关联起来，实现一键同步切换。
