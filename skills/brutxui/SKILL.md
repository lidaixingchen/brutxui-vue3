---
name: brutxui
description: 在 Vue 3 业务项目中接入或使用 BrutxUI 时使用。适用于用户指定 BrutxUI，或目标模块采用 brutx-ui-vue、brutx-vue 安装的源码，需要安装组件、组合页面、处理表单与通知、定制主题或切换语言的任务。
---

# BrutxUI 使用指南

## 识别项目

查看目标模块的相邻导入、`package.json`、`components.json` 和样式入口。用户只描述新粗野主义风格时，沿用项目技术栈和现有组件。引入 BrutxUI 需要用户指定或项目已有接入依据。

- **npm 包**按已安装版本的公开入口具名导入。确认应用已引入 `brutx-ui-vue/style.css`。
- **CLI 源码**按项目别名和实际安装文件导入。先查看 `components.json` 的 `aliases`、`sharedBase` 和 `tailwind`，再检查本地定制。
- 两种方式共存时，沿用目标模块的方式。示例与本地版本有差异时，以目标项目的类型和实现为准。

## 按任务查阅

| 任务 | 阅读入口 |
| --- | --- |
| 安装、预览更新、排查样式 | [接入项目](./references/installation.md) |
| 找组件名称、npm 入口、CLI 安装名和文件 | [组件与区块索引](./references/components.md) |
| 登录、校验与提交反馈 | [登录表单与通知](./references/installation.md#登录表单与通知)、[Form](./references/components/form.md#form)、[Toast](./references/components/feedback.md#toast) |
| 组装浮层、调用组合式函数 | [Dialog](./references/components/feedback.md#dialog)、[组合式函数与应用上下文](./references/composables.md) |
| 开发页面 | [定价与营销](./references/blocks/marketing.md#pricingsection)、[导航与命令搜索](./references/blocks/layout-nav.md)、[表格与步骤](./references/blocks/dashboard.md) |
| 上传、加载与结果处理 | [上传附件](./references/blocks/interactive.md)、[认证与加载](./references/blocks/pages.md)、[反馈与重试](./references/blocks/feedback.md) |
| 设置主题、亮暗模式和服务端首屏 | [主题与样式](./references/design-tokens.md) |
| 切换界面语言或替换组件文案 | [语言与翻译](./references/locale.md) |

## 实现与验证

给出目标项目能解析的导入、必要的样式和上下文。组件组需要组合时，写明每个部件的来源。将事件接到业务状态，标出由应用提供的接口或数据。

运行项目已有的类型检查和相关测试。能打开页面时，验证关键交互、键盘焦点和失败后的恢复。说明实际运行的检查和仍需在业务环境验证的条件。
