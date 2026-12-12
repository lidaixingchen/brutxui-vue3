---
layout: home

hero:
  name: BrutxUI
  text: Vue 3 新粗野主义组件库
  tagline: 为 Vue 3 和 Tailwind CSS 提供粗边框、硬阴影和可定制主题。通过 npm 导入组件，或用 CLI 安装源码。
  actions:
    - theme: brand
      text: 快速开始 →
      link: /guide/getting-started
    - theme: alt
      text: 浏览组件
      link: /components/
features:
  - icon:
      light: /icons/palette.svg
      dark: /icons/palette.svg
      wrap: true
    title: 粗野主义设计系统
    details: 通过 CSS 自定义属性调整颜色、边框和阴影，也可以使用 Classic、Pastel、Mono 和 Warm 主题。
  - icon:
      light: /icons/accessibility.svg
      dark: /icons/accessibility.svg
      wrap: true
    title: 无障碍原语
    details: 使用 reka-ui 原语提供键盘导航、焦点管理和 ARIA 语义，支持在业务界面中组合交互组件。
  - icon:
      light: /icons/shield-check.svg
      dark: /icons/shield-check.svg
      wrap: true
    title: TypeScript 类型
    details: 组件提供类型声明，便于在编辑器中查看属性、事件和视觉变体。
  - icon:
      light: /icons/clipboard.svg
      dark: /icons/clipboard.svg
      wrap: true
    title: 源码安装
    details: 将组件源码安装到项目目录，通过版本控制管理文件，并按业务需求修改组件。
  - icon:
      light: /icons/terminal.svg
      dark: /icons/terminal.svg
      wrap: true
    title: CLI 工具
    details: 使用 brutx-vue 初始化配置、按需添加组件，并在合并上游更新前预览改动。
  - icon:
      light: /icons/zap.svg
      dark: /icons/zap.svg
      wrap: true
    title: npm 组件包
    details: 在 Vue 3.5+ 和 Tailwind CSS 4 项目中导入组件及样式，通过包管理器升级。
---

<HomeComponentShowcase />

<HomeCodePreview />

<HomeStats />
