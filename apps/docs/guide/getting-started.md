---
title: 快速开始
description: 选择安装方式，在 Vue 3 项目中显示第一个 BrutxUI 按钮
---

# 快速开始

BrutxUI 是一套面向 Vue 3 的新粗野主义组件库。任选一种安装方式，在 Vite + Vue 3 项目中渲染第一个按钮。

## 用 npm 包安装 {#npm}

适合通过包管理器维护组件版本的项目。在项目根目录运行：

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

在 `src/main.ts` 中引入组件样式：

<<< @/.vitepress/examples/installation-modes.ts

将以下内容放入 `src/App.vue`：

<<< @/.vitepress/examples/installation-button-npm.vue

## 用 CLI 安装源码 {#cli}

适合需要在项目中修改组件源码的团队。先按 [Vite 安装指南](./installation-vite.md#configure-tailwind) 配置 Tailwind CSS 和 `@` 别名，再在项目根目录运行：

```bash
pnpm dlx brutx-vue@latest init --yes
pnpm dlx brutx-vue@latest add button --yes
```

将以下内容放入 `src/App.vue`：

<<< @/.vitepress/examples/installation-button-source.vue.txt{vue}

## 确认样式与交互

运行 `pnpm dev`，打开终端显示的地址。页面应显示带主色背景、粗边框和硬阴影的「Hello BrutxUI」按钮。用 Tab 键聚焦按钮时应看到焦点环，用鼠标按住按钮时应看到阴影收起。

## 下一步

- 从空目录开始或排查样式入口，参阅 [Vite 安装指南](./installation-vite.md)。
- 需要逐个迁移文件到目标项目时，参阅 [手动安装](./installation-manual.md)。
- 按需浏览 [组件](../components/alert.md)、[主题与令牌](./theme.md) 和 [国际化](./locale.md)。
- 为业务项目配置编码助手，参阅 [AI 集成](./ai.md)。
