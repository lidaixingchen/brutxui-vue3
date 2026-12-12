# Brutx UI

`brutx-ui-vue` 为 Vue 3 项目提供新粗野主义组件和样式。

**[English](./README-en.md)**

[![npm version](https://img.shields.io/npm/v/brutx-ui-vue.svg?style=flat-square&color=FF6B6B)](https://www.npmjs.com/package/brutx-ui-vue)
[![npm downloads](https://img.shields.io/npm/dm/brutx-ui-vue.svg?style=flat-square)](https://www.npmjs.com/package/brutx-ui-vue)
[![License: MIT](https://img.shields.io/badge/License-MIT-4ECDC4.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0+-FFE66D.svg?style=flat-square)](https://www.typescriptlang.org/)

## 安装并渲染 Button

在使用 Vue 3.5+ 和 Tailwind CSS 4 的项目中运行以下命令。Button 使用 `@lucide/vue` 的加载图标和 `reka-ui` 的原语。

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

在应用入口（如 `src/main.ts`）引入样式。

```ts
import 'brutx-ui-vue/style.css'
```

在页面中，从组件子路径导入并渲染 Button。页面应显示带边框和硬阴影的按钮。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
</script>

<template>
  <Button variant="primary">开始使用</Button>
</template>
```

## 选择导入路径和依赖

优先使用 `brutx-ui-vue/button` 这样的公开组件子路径。按实际组件安装功能依赖，例如轮播使用 `embla-carousel-vue`，表单校验使用 `vee-validate`，日历与日期选择使用 `v-calendar`，虚拟滚动使用 `@tanstack/vue-virtual`。

如果运行环境让 Node.js 直接加载 `brutx-ui-vue` 根入口，例如 SSR 将包外部化时，即使只用 Button 也需要能解析 `@lucide/vue`、`embla-carousel-vue` 和 `vee-validate`。用打包器处理根入口时，实际解析的模块取决于打包配置。若出现缺失依赖，检查报错对应的入口和组件。

## 下一步

- 浏览现有组件和使用示例。[组件目录](https://lidaixingchen.github.io/brutxui-vue3/components/) · [Vite 安装指南](https://lidaixingchen.github.io/brutxui-vue3/guide/installation-vite)
- 切换暗色或使用 Classic、Pastel、Mono、Warm 主题。设置全局语言或为 Vue 子树提供局部翻译。[主题指南](https://lidaixingchen.github.io/brutxui-vue3/guide/theme) · [国际化指南](https://lidaixingchen.github.io/brutxui-vue3/guide/locale)
- 通过包管理器升级 `brutx-ui-vue`，再核对项目中的导入与组件用法。[迁移指南](https://lidaixingchen.github.io/brutxui-vue3/guide/migration)
- 需要直接定制组件源码时，用 CLI 将组件安装到项目中。[CLI 指南](https://lidaixingchen.github.io/brutxui-vue3/guide/cli)

## 在业务项目中使用 AI 技能

从 GitHub 克隆或下载仓库源码，取得完整的 `skills/brutxui/` 目录，包括 `SKILL.md` 和 `references/`。将目录放到助手支持的技能路径，并确认工具已识别 `brutxui`。[技能目录](https://github.com/lidaixingchen/brutxui-vue3/tree/main/skills/brutxui) · [AI 集成指南](https://lidaixingchen.github.io/brutxui-vue3/guide/ai)

## 许可证

基于 [MIT 许可证](../../LICENSE) 开源。
