<div align="center">
  <img src="apps/docs/public/favicon.svg" alt="Brutx Logo" width="120" height="120" />

  # BrutxUI

  **面向 Vue 3 + Tailwind CSS 的新粗野主义组件库。**

  粗边框、硬阴影和 CSS 主题令牌，支持通过 npm 导入组件或通过 CLI 安装源码。

  [English](docs/README-en.md) · 中文

  ### 组件库 (`brutx-ui-vue`)
  [![npm version](https://img.shields.io/npm/v/brutx-ui-vue.svg?style=flat-square&color=FF6B6B)](https://www.npmjs.com/package/brutx-ui-vue)
  [![npm downloads](https://img.shields.io/npm/dm/brutx-ui-vue.svg?style=flat-square&color=4ECDC4)](https://www.npmjs.com/package/brutx-ui-vue)

  ### CLI 工具 (`brutx-vue`)
  [![npm version](https://img.shields.io/npm/v/brutx-vue.svg?style=flat-square&color=FFE66D)](https://www.npmjs.com/package/brutx-vue)
  [![npm downloads](https://img.shields.io/npm/dm/brutx-vue.svg?style=flat-square&color=4ECDC4)](https://www.npmjs.com/package/brutx-vue)

  ### 仓库开发环境
  [![License: MIT](https://img.shields.io/badge/License-MIT-4ECDC4.svg?style=flat-square)](https://opensource.org/licenses/MIT)
  [![TypeScript](https://img.shields.io/badge/TypeScript-6.0+-FFE66D.svg?style=flat-square)](https://www.typescriptlang.org/)
  [![Vue 3](https://img.shields.io/badge/Vue_3-3.5+-4FC08D.svg?style=flat-square&logo=vuedotjs&logoColor=white)](https://vuejs.org/)
  [![Vite](https://img.shields.io/badge/Vite-8+-646CFF.svg?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
  [![Node.js](https://img.shields.io/badge/Node.js-22.13%2B%20%7C%2024%20%7C%2026%2B-339933.svg?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
  [![pnpm](https://img.shields.io/badge/pnpm-11+-F69220.svg?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)


  <br />

  [文档与预览](https://lidaixingchen.github.io/brutxui-vue3/) · [npm 组件库](https://www.npmjs.com/package/brutx-ui-vue) · [npm CLI](https://www.npmjs.com/package/brutx-vue) · [报告问题](https://github.com/lidaixingchen/brutxui-vue3/issues)
</div>

## 开始使用

在 Vue 3.5+ 和 Tailwind CSS 4 项目中，根据组件的维护方式选择一条路径。

### 使用 npm 包

把组件作为依赖，由包管理器统一升级。以下命令安装 Button 示例所需的依赖。

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

在应用入口（如 `src/main.ts`）中加入 `import 'brutx-ui-vue/style.css'`，然后在页面中渲染按钮。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
</script>

<template>
  <Button variant="primary">开始使用</Button>
</template>
```

用 `pnpm up brutx-ui-vue --latest` 升级，按迁移指南核对受影响的导入与组件用法。[UI 包与依赖说明](packages/ui/README.md) · [迁移指南](apps/docs/guide/migration.md)

### 使用 CLI 安装源码

把组件源码纳入项目的版本控制，可以直接修改组件实现。在已配置 Tailwind CSS 的 Vue 项目根目录运行以下命令。

```bash
pnpm dlx brutx-vue@latest init
pnpm dlx brutx-vue@latest add button
```

默认 Vite 配置下，从 `@/components/ui/button/Button.vue` 默认导入 Button，再用上方的模板渲染。自定义路径时，以 `components.json` 和实际生成的文件为准。

升级时先运行 `pnpm dlx brutx-vue@latest update button --dry-run`，核对结果后去掉 `--dry-run`。CLI 按文件合并本地修改和上游变更，升级后请检查差异并处理冲突。[Vite 安装指南](apps/docs/guide/installation-vite.md) · [CLI 指南](apps/docs/guide/cli.md)

## 主题与语言

通过 CSS 自定义属性调整边框、圆角与阴影。将覆盖样式放在 BrutxUI 样式之后。

```css
:root {
  --brutal-border-width: 2px;
  --brutal-radius: 4px;
  --brutal-shadow-offset-x: 3px;
  --brutal-shadow-offset-y: 3px;
}
```

内置 Classic、Pastel、Mono 和 Warm 四套主题，以及中文（`zh-CN`，默认）和英文（`en`）语言包。[主题指南](apps/docs/guide/theme.md) · [主题实验室](https://lidaixingchen.github.io/brutxui-vue3/guide/theme-playground) · [国际化指南](apps/docs/guide/locale.md)

## 在业务项目中使用 AI 技能

从仓库克隆或下载源码，取得完整的 [`skills/brutxui/` 目录](skills/brutxui/)，包括 `SKILL.md` 与 `references/`。按所用助手的技能安装方式，将目录放到业务项目的技能路径或工具支持的位置。确认工具已识别 `brutxui` 后，可以请它根据当前项目的安装方式使用 Button 或构建登录表单。[AI 集成指南](apps/docs/guide/ai.md)

## 贡献与开发

有关本地开发、测试与提交步骤，请参阅[贡献指南](CONTRIBUTING.md)。

## 致谢

本项目基于 [dev-snake](https://github.com/dev-snake) 的新粗野主义项目 [BrutxUI](https://github.com/dev-snake/brutxui) 移植、开发与维护。

## 许可证

BrutxUI 使用 [MIT 许可证](LICENSE)。
