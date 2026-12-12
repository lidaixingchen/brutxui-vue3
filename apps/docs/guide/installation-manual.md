---
title: 手动安装
description: 从本地注册表导出组件源码并手动接入 Vue 3 项目
---

# 手动安装

如果目标项目需要逐个审查和复制源码，可以在临时 Vite 项目中从注册表导出组件及其共享依赖，再把所需文件迁入目标项目。以下步骤以 Button 为例。

## 准备目标项目

在目标项目中按 [Vite 安装指南](./installation-vite.md#configure-tailwind) 配置 Tailwind CSS、全局样式和 `@` 别名。下面的示例使用 `src/` 作为应用源码目录。安装 Button 的运行依赖：

```bash
pnpm add reka-ui @lucide/vue class-variance-authority clsx tailwind-merge
```

## 从本地注册表导出源码

另开一个终端，进入 [BrutxUI 仓库](https://github.com/lidaixingchen/brutxui-vue3) 的本地检出目录，运行以下命令。注册表与 CLI 从同一个检出构建，`add` 会把 Button、共用代码和传递依赖写入临时项目，并将导入改写为可在目标项目中使用的路径。

<<< @/.vitepress/examples/installation-manual.sh

## 复制文件与加载样式

从临时项目的 `$stage_dir/source-stage/src/` 将以下内容复制到目标项目的 `src/` 下，保持相对路径。目标位置已有文件时，先比较差异和导入路径，再逐个合并。

| 相对路径 | 用途 |
| --- | --- |
| `components/ui/button/` | Button、变体定义和目录入口 |
| `components/brutx/shared/` | `cn()`、共享工具和组合式函数，包括 Button 使用的语言、动效及减弱动效支持 |
| `locales/` | 语言包和类型，由 Button 的 `locale-zh-cn` 注册表依赖提供 |
| `brutx-tokens.css` | 初始化时生成的主题令牌与工具类 |

如果目标项目的全局入口为 `src/style.css`，在它的顶部保留 Tailwind 导入并加入以下令牌导入。其他 CSS 入口按该文件与 `brutx-tokens.css` 的相对位置调整路径。

```css
@import 'tailwindcss';
@import './brutx-tokens.css';
```

## 验证组件

在目标项目的 `src/App.vue` 中渲染 Button：

<<< @/.vitepress/examples/installation-button-source.vue.txt{vue}

运行 `pnpm dev`，确认按钮显示主色背景、粗边框和硬阴影，并可通过 Tab 键聚焦。运行 `pnpm build`，检查组件和共享依赖能否解析。添加其他组件时，按临时项目实际写入的文件与依赖重新核对复制清单。
