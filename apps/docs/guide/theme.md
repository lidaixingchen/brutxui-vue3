---
title: 主题与令牌
description: 了解 BrutxUI 的 CSS 变量令牌、主题预设与纹理工具系统
---

# 主题与令牌

先选择[主题预设](#主题预设)，把它应用到整页或局部区域。需要调整颜色、边框、圆角或阴影时，在同一作用域[覆盖令牌](#自定义令牌)。需要交互切换时，使用 [`useTheme`](#usetheme-组合式函数)。也可以在[主题实验室](/guide/theme-playground)预览亮暗模式、检查文本对比度并复制 CSS。

---

## CSS 变量（设计令牌）

库样式在亮色和暗色作用域中定义基础 `--brutal-*` 令牌。当前预设的实际值可在主题实验室查看。

| 令牌 | 用途 |
| --- | --- |
| `--brutal-border-width` | 标准组件边框宽度 |
| `--brutal-border-color` | 边框颜色 |
| `--brutal-shadow-offset-x` | 阴影水平偏移 |
| `--brutal-shadow-offset-y` | 阴影垂直偏移 |
| `--brutal-shadow-color` | 阴影颜色 |
| `--brutal-radius` | 圆角元素的边框圆角 |
| `--brutal-bg` | 背景颜色 |
| `--brutal-fg` | 前景（文本）颜色 |
| `--brutal-primary` | 主色 |
| `--brutal-primary-foreground` | 主色前景文字 |
| `--brutal-secondary` | 辅助色 |
| `--brutal-secondary-foreground` | 辅助色前景文字 |
| `--brutal-accent` | 强调色 |
| `--brutal-accent-foreground` | 强调色前景文字 |
| `--brutal-item-highlight` | 集合当前项高亮 |
| `--brutal-item-highlight-foreground` | 集合高亮前景 |
| `--brutal-destructive` | 危险/错误颜色 |
| `--brutal-destructive-foreground` | 危险色前景文字 |
| `--brutal-success` | 成功颜色 |
| `--brutal-success-foreground` | 成功色前景文字 |
| `--brutal-muted` | 柔和背景 |
| `--brutal-muted-foreground` | 柔和文本颜色 |
| `--brutal-ring` | 焦点环颜色 |
| `--brutal-info` | 信息颜色 |
| `--brutal-info-foreground` | 信息色前景文字 |
| `--brutal-status-success` | 状态指示器成功色 |
| `--brutal-status-success-foreground` | 状态成功色前景文字 |
| `--brutal-status-warning` | 状态指示器警告色 |
| `--brutal-status-warning-foreground` | 状态警告色前景文字 |
| `--brutal-status-info` | 状态指示器信息色 |
| `--brutal-status-info-foreground` | 状态信息色前景文字 |
| `--brutal-status-error` | 状态指示器错误色 |
| `--brutal-status-error-foreground` | 状态错误色前景文字 |
| `--brutal-overlay` | 遮罩背景 |
| `--brutal-overlay-subtle` | 微妙浅层遮罩背景 |
| `--brutal-placeholder` | 占位符文本颜色 |
| `--brutal-black` | 品牌标准黑色 |
| `--brutal-yellow` | 品牌标准黄色 |


---

## 集合选项高亮

Select、Command、Combobox、Cascader、TreeSelect、TreeView、Transfer 与 DropdownMenu 的当前项使用独立高亮色对。Classic 明暗模式默认均为 `#FFE600` 配 `#000000`；Pastel、Mono、Warm 分别使用自身强调色对。选择标记与键盘焦点分别表达，高亮保持行位置和字重稳定。

通过以下变量让集合高亮跟随自定义强调色：

```css
.theme-custom {
    --brutal-item-highlight: var(--brutal-accent);
    --brutal-item-highlight-foreground: var(--brutal-accent-foreground);
}
```

也可以通过公开主题接口配置：

```ts
import { useTheme } from 'brutx-ui-vue'

const { setCustomVariable } = useTheme()
setCustomVariable('--brutal-item-highlight', 'var(--brutal-accent)')
setCustomVariable('--brutal-item-highlight-foreground', 'var(--brutal-accent-foreground)')
```

已有主题只覆盖 `accent` 时，应同时配置上述新色对；内部完整 `ThemeTokens` 对象需提供 `itemHighlight` 与 `itemHighlightForeground` 字段。文字对比度至少为 4.5:1，并在主题实验室分别核验明暗模式。

## 主题预设

样式表已包含四个主题。把预设类加到需要应用主题的容器，后代组件会继承对应的令牌。在其他预设内部使用 Classic 时，在局部容器上设置 `data-brutx-color-mode="light"` 或 `data-brutx-color-mode="dark"`。

```html
<section class="theme-pastel">
  <!-- 此区域的组件使用 Pastel 主题。 -->
</section>
```

### Classic（默认基底）

Classic 是默认主题，使用高饱和色、粗边框与硬阴影。

### Pastel

使用 `theme-pastel` 应用柔和粉彩、圆角和较浅的硬阴影。

### Mono

使用 `theme-mono` 应用黑白灰配色、粗边框和硬阴影。

### Warm（暖色粗野主义）

使用 `theme-warm` 应用奶油色和暖棕色。

---

## 弹层的局部主题

`PopoverContent`、`SelectContent`、`TooltipContent`、`DropdownMenuContent`、`DropdownMenuSubContent`、`DialogContent`、`AlertDialogContent` 和 `SheetContent` 自动继承触发器所在作用域的主题预设、解析后的亮暗模式和 `--brutal-*` 运行时令牌。弹层打开期间会同步当前祖先的主题类名、颜色模式与内联令牌。同一触发器经 Teleport 移入另一作用域时，弹层随新的祖先更新。嵌套弹层沿各自触发器继承，多组主题可以并存。ColorPicker 等复用 Popover 的组件也会继承这套行为。Tooltip 保持前景与背景令牌互换的反色样式。

可通过内容面板自身的 `class` 或内联 `style` 继续覆盖令牌。要统一调整浮层层级，在库样式之后覆盖 `:root` 上的 `--z-index-dialog` 或 `--z-index-popover`。挂载到 `body` 的浮层也会继承根令牌，并跟随媒体查询更新。

声明式 `MessageBox` 继承组件所在的主题作用域。函数式 `showMessageBox` 及其便捷方法在调用时从当前焦点元素继承主题。

## 自定义令牌

在 `:root` 级别覆盖令牌以进行全局修改：

```css
:root {
    --brutal-primary: #8B5CF6;
    --brutal-primary-foreground: #000000;
    --brutal-secondary: #06B6D4;
    --brutal-radius: 4px;
}
```

或将覆盖范围限定到特定区域：

```css
.sidebar {
    --brutal-primary: #8B5CF6;
    --brutal-primary-foreground: #000000;
    --brutal-border-width: 2px;
}
```

`border-3`、`rounded-brutal` 与 `shadow-brutal*` 会读取组件所在作用域的边框宽度、圆角半径和阴影令牌。容器覆盖和组件自身的内联样式都可用于实时调整这些形态；`border-3` 与 `rounded-brutal` 的 Tailwind 工具类会在使用它们的元素上解析令牌。

也可以在[主题实验室](/guide/theme-playground)中选择基底主题并调节 token，然后复制生成的 CSS 到项目中。

---

## Tailwind 工具类

BrutxUI 注册了以下引用 CSS 变量的 Tailwind 工具类：

### 边框与圆角

| 工具类 | 映射到 | 说明 |
| :--- | :--- | :--- |
| `border-3` | `border-width: var(--brutal-border-width)` | 在使用元素所在作用域解析粗野标准边框粗细 |
| `border-brutal` | `border-color: var(--brutal-border-color)` | 边框主颜色 |
| `rounded-brutal` | `border-radius: var(--brutal-radius)` | 在使用元素所在作用域解析圆角半径 |

### 阴影

| 工具类 | 说明 |
| :--- | :--- |
| `shadow-brutal` | 标准 1 倍完整硬投影 |
| `shadow-brutal-sm` | 0.5 倍微型硬投影 |
| `shadow-brutal-lg` | 1.5 倍加深硬投影 |
| `shadow-brutal-xl` | 2 倍特大硬投影 |
| `shadow-brutal-primary` | 主色硬投影 |
| `shadow-brutal-secondary` | 辅助色硬投影 |
| `shadow-brutal-destructive` | 危险色硬投影 |
| `shadow-brutal-stacked` | 多层三明治立体彩虹投影 |
| `shadow-brutal-inset` | 冲压内嵌凹槽投影 |

### 颜色与浅色衍生背景

| 工具类 | 映射变量 / 机制 |
| :--- | :--- |
| `bg-brutal-bg` / `text-brutal-fg` | 画布背景与正文主前景色 |
| `bg-brutal-primary` / `text-brutal-primary-foreground` | 核心品牌主色及文字色 |
| `bg-brutal-secondary` / `text-brutal-secondary-foreground` | 辅助强调色及文字色 |
| `bg-brutal-accent` / `text-brutal-accent-foreground` | 亮眼强调色及文字色 |
| `bg-brutal-destructive` / `text-brutal-destructive-foreground` | 危险/警示色及文字色 |
| `bg-brutal-success` / `text-brutal-success-foreground` | 成功色及文字色 |
| `bg-brutal-info` / `text-brutal-info-foreground` | 信息色及文字色 |
| `bg-brutal-muted` / `text-brutal-muted-foreground` | 次级灰色背景与文本 |
| `text-brutal-placeholder` | 占位符灰色文本 |
| `ring-brutal-ring` | 焦点指示环颜色 |
| `bg-brutal-*-subtle` | 衍生浅色背景（如 `bg-brutal-primary-subtle`，与当前主题底色自动融合） |

### 纹理工具类（Patterns）

为卡片、横幅或页面背景添加经典工业粗野风纹理：

| 工具类 | 说明 |
| :--- | :--- |
| `bg-pattern-dots` | 半色调点阵：报刊网点印花、胶印网屏 |
| `bg-pattern-grid` | 蓝图方格：毫米坐标纸、CAD 工程图 |
| `bg-pattern-hazard` | 警戒斜纹：工业警示柱、施工重型机械 |
| `bg-pattern-hatch` | 细斜线填充：工程制图剖面线、表头底纹 |
| `bg-pattern-scanlines` | 扫描线：CRT 终端扫描余辉 |

---

## 暗色模式

BrutxUI 通过 `.dark` 类支持暗色模式。当 `dark` 类被应用到 `<html>` 或容器元素时，所有 CSS 变量会自动切换为暗色值。

```html
<html class="dark">
    <!-- Dark mode active -->
</html>
```

---

## useTheme 组合式函数

BrutxUI 提供了 `useTheme` 组合式函数，用于在运行时切换主题和暗色模式。

```ts
import { useTheme } from 'brutx-ui-vue'

const {
    theme,
    colorMode,
    resolvedColorMode,
    isSystemDark,
    setTheme,
    setCustomVariable,
    removeCustomVariable,
    toggleColorMode,
    applyColorMode,
    initTheme,
} = useTheme()
```

### 文档级主题与局部主题

整页由一个应用管理时，省略 `target`。主题应用到 `<html>`，并使用 `brutx-theme` 和 `brutx-color-mode` 保存用户偏好。偏好优先级依次是显式选择、初始快照、有效的存储值、配置的默认值。省略 `defaultColorMode` 时，在没有有效存储或初始快照的情况下，客户端初始化后跟随系统。

独立组件子树在 `provideTheme()` 中传入 `target`。同一文档内嵌入多个独立应用时，给每个应用配置 `app.use(BrutxUIPlugin, { theme: { target } })`，目标使用各自的挂载元素或包裹相关后代的容器。目标可以是 DOM 元素或模板 ref。ref 获得元素后应用主题。更换或清空 ref、销毁主题实例或卸载提供者时，旧目标会恢复宿主最近声明的主题类、颜色模式和被主题覆盖的内联变量。局部偏好保存在各自实例的内存中。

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

CLI 源码安装请从本地组合式函数导入 `provideTheme`，并使用同版本的 CLI 样式表。

### API

| 属性/方法 | 类型 | 说明 |
|-----------|------|------|
| `theme` | `Readonly<Ref<ThemeName>>` | 当前主题名称（响应式） |
| `colorMode` | `Readonly<Ref<ColorMode>>` | 当前颜色模式（响应式） |
| `resolvedColorMode` | `ComputedRef<'light' \| 'dark'>` | 实际应用的颜色模式（system 模式下解析后的值） |
| `isSystemDark` | `Readonly<Ref<boolean>>` | 系统当前是否为暗色模式 |
| `setTheme(name)` | `(name: ThemeName) => void` | 更新目标的主题预设。文档级主题同时保存用户偏好 |
| `setCustomVariable(name, value)` | `(name: \`--${string}\`, value: string) => void` | 在主题目标上设置自定义 CSS 变量 |
| `removeCustomVariable(name)` | `(name: \`--${string}\`) => void` | 移除自定义 CSS 变量 |
| `toggleColorMode()` | `() => void` | 在解析后的亮、暗两种模式间切换 |
| `applyColorMode(mode)` | `(mode: ColorMode) => void` | 设置指定的颜色模式 |
| `initTheme()` | `() => void` | 应用主题状态并开始监听系统颜色模式。文档级主题可从 `localStorage` 恢复用户偏好 |
| `getSnapshot()` | `() => ThemeSnapshot` | 读取当前主题、配置的颜色模式和解析后的实际模式 |
| `destroy()` | `() => void` | 释放主题目标并停止监听系统颜色模式 |

### SSR 手动初始化

服务端渲染时，通过 `createSSRApp()` 创建应用，在服务端和客户端安装 `BrutxUIPlugin`，并为 `theme` 传入 `initialization: 'manual'` 和相同的 `initialState`。等客户端所有使用该主题实例的水合边界完成后，再调用 `app.runWithContext(() => useTheme().initTheme())`。局部子树同时传入模板 ref 作为 `target`，在子树水合后对返回的实例调用 `initTheme()`。服务端首帧需要局部主题样式时，根据同一份快照在目标元素上输出 `class="theme-<name>"` 和 `data-brutx-color-mode`（`light` 或 `dark`）。

显式初始化之前，`setTheme()`、`applyColorMode()` 和 `toggleColorMode()` 仅更新当前主题实例，自定义 CSS 变量变更也暂存在实例中。调用 `initTheme()` 后，实例将主题、颜色模式及待应用的 CSS 变量同步到主题目标，并开始监听系统颜色模式。文档级主题还会保存显式选择。

### 使用示例

纯客户端渲染时，可在挂载前恢复用户偏好。先安装插件，再通过 `app.runWithContext()` 初始化应用提供的主题实例。组件中的 `useTheme()` 会获取同一个实例。

```ts
// main.ts
import { createApp } from 'vue'
import App from './App.vue'
import { BrutxUIPlugin, useTheme } from 'brutx-ui-vue'
import 'brutx-ui-vue/style.css'

const app = createApp(App)
app.use(BrutxUIPlugin)
app.runWithContext(() => useTheme().initTheme())
app.mount('#app')
```

在组件中切换主题和暗色模式：

```vue
<script setup lang="ts">
import { SelectValue } from 'reka-ui'
import { useTheme, Select, SelectTrigger, SelectContent, SelectItem, Button } from 'brutx-ui-vue'

const { theme, colorMode, setTheme, toggleColorMode } = useTheme()

const themes = [
    { value: 'classic', label: 'Classic' },
    { value: 'pastel', label: 'Pastel' },
    { value: 'mono', label: 'Mono' },
    { value: 'warm', label: 'Warm' },
] as const

function handleThemeChange(value: string | undefined) {
    const selectedTheme = themes.find(({ value: name }) => name === value)
    if (selectedTheme) setTheme(selectedTheme.value)
}
</script>

<template>
    <div class="flex items-center gap-3">
        <Select :model-value="theme" @update:model-value="handleThemeChange">
            <SelectTrigger size="sm" class="w-auto min-w-[8rem]">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem v-for="t in themes" :key="t.value" :value="t.value">
                    {{ t.label }}
                </SelectItem>
            </SelectContent>
        </Select>
        <Button variant="default" size="sm" v-on="{ click: toggleColorMode }">
            {{ colorMode === 'light' ? '亮色' : colorMode === 'dark' ? '暗色' : '系统' }}
        </Button>
    </div>
</template>
```

### 运行时主题定制

`setCustomVariable` 和 `removeCustomVariable` 用于在运行时动态写入或清除任意 CSS 变量（写入主题目标的内联样式，文档级主题的目标为 `<html>`）。适合“用户自定义主色”、“品牌色即时预览”、“运行时调整边框粗细”等场景，无需重新构建 CSS。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useTheme, Button, Input } from 'brutx-ui-vue'

const { setCustomVariable, removeCustomVariable } = useTheme()

const primaryColor = ref('#8B5CF6')
const borderWidth = ref('3px')

function applyPrimary() {
    setCustomVariable('--brutal-primary', primaryColor.value)
}

function applyBorderWidth() {
    setCustomVariable('--brutal-border-width', borderWidth.value)
}

function reset() {
    removeCustomVariable('--brutal-primary')
    removeCustomVariable('--brutal-border-width')
}
</script>

<template>
    <div class="flex flex-col gap-3">
        <div class="flex items-center gap-2">
            <Input v-model="primaryColor" size="sm" class="w-40" placeholder="主色（如 #8B5CF6）" />
            <Button variant="default" size="sm" v-on="{ click: applyPrimary }">应用主色</Button>
        </div>
        <div class="flex items-center gap-2">
            <Input v-model="borderWidth" size="sm" class="w-40" placeholder="边框宽度（如 5px）" />
            <Button variant="default" size="sm" v-on="{ click: applyBorderWidth }">应用边框</Button>
        </div>
        <Button variant="outline" size="sm" v-on="{ click: reset }">恢复默认</Button>
    </div>
</template>
```

---

## ColorModeSwitcher 组件

BrutxUI 提供了开箱即用的 `ColorModeSwitcher` 组件，支持三种显示模式：

```vue
<script setup>
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <!-- 图标模式（默认） -->
    <ColorModeSwitcher />

    <!-- 按钮模式 -->
    <ColorModeSwitcher display="button" />

    <!-- 下拉选择模式 -->
    <ColorModeSwitcher display="select" />

    <!-- 不显示 system 选项 -->
    <ColorModeSwitcher :show-system="false" />
</template>
```

### Props

| 属性 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `display` | `'icon' \| 'button' \| 'select'` | `'icon'` | 显示模式 |
| `showSystem` | `boolean` | `true` | 是否显示 "system" 选项 |
