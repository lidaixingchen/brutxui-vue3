---
title: 安装（Vite）
description: 在 Vite + Vue 3 项目中使用 npm 包或 CLI 源码安装 BrutxUI
---

# 安装（Vite）

通过 npm 包使用预构建组件，由包管理器处理升级。通过 CLI 安装源码，将组件纳入项目代码，再按需用 [CLI 更新命令](./cli.md) 管理变更。

## 准备 Vue 项目

使用 Vue 3.5 或更高版本，并选择满足 Vite 版本要求的 Node.js。`brutx-vue` 声明的最低版本为 Node.js 22。建议使用 Node.js 24 或 22.13 及以上的 22.x 版本。

从空目录开始时，创建 Vue + TypeScript 项目并安装依赖：

```bash
pnpm create vite my-app --template vue-ts --no-interactive
cd my-app
pnpm install
```

## 使用 npm 包 {#npm}

安装组件库以及 Button 使用的图标依赖：

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

在 `src/main.ts` 中引入预编译的组件样式：

<<< @/.vitepress/examples/installation-modes.ts

在 `src/App.vue` 中使用 Button 的公开子路径：

<<< @/.vitepress/examples/installation-button-npm.vue

扩展到其他组件时，按实际功能补充依赖，例如 Carousel 使用 `embla-carousel-vue`，Form 使用 `vee-validate`。如果在 Node.js 中直接加载 `brutx-ui-vue` 根入口，入口本身会解析 `@lucide/vue`、`embla-carousel-vue` 和 `vee-validate`。通过组件子路径导入时，按对应组件所需的依赖安装。

## 使用 CLI 源码 {#cli}

### 配置 Tailwind CSS 与别名 {#configure-tailwind}

安装 Tailwind CSS 4 和 Vite 插件：

```bash
pnpm add -D tailwindcss @tailwindcss/vite
```

在 `vite.config.ts` 中保留已有配置，加入 Tailwind 插件，并将 `@` 指向 `src/`：

<<< @/.vitepress/examples/installation-vite.config.ts.txt{ts}

在应用使用的 TypeScript 配置中加入同一映射。Vite 的 Vue + TypeScript 模板使用 `tsconfig.app.json`。把以下字段合并到现有的 `compilerOptions`：

```json
{
    "paths": {
        "@/*": ["./src/*"]
    }
}
```

在全局样式入口顶部添加 `@import 'tailwindcss';`，并在 `src/main.ts` 中加载该样式。Vite 模板默认加载 `src/style.css`。

### 初始化并添加 Button {#install-button}

```bash
pnpm dlx brutx-vue@latest init --yes
pnpm dlx brutx-vue@latest add button --yes
```

默认 Vite 项目中，`init --yes` 会创建 `components.json`、把令牌写入 `src/brutx-tokens.css` 并从全局样式入口引入，同时安装基础依赖。配置中的 `sharedBase` 默认为 `@/components/brutx/shared`，因此共享工具实际写入 `src/components/brutx/shared/utils.ts`。`aliases.utils` 的默认配置值为 `@/lib/utils`。使用已有配置或自定义别名时，应核对 `sharedBase`、`tailwind.css` 与实际安装文件。

`add button` 会安装 Button、它的共享代码与语言包。默认文件为 `src/components/ui/button/Button.vue`：

<<< @/.vitepress/examples/installation-button-source.vue.txt{vue}

## 验证安装 {#verify}

运行 `pnpm dev`，打开终端显示的地址。默认主题下，Button 会显示主色背景、粗边框和硬阴影，用鼠标按住时阴影收起。如果按钮只有文字或浏览器默认样式，检查应用入口是否加载了所选安装方式的样式文件。CLI 路径还需确认该文件已引入 Tailwind CSS 和 BrutxUI 令牌。

接下来可以查看 [CLI 命令](./cli.md)、[主题与令牌](./theme.md) 和 [国际化](./locale.md)。
