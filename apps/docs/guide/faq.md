---
title: 常见问题
description: BrutxUI 使用过程中常见问题及解答。
---

# 常见问题

## 安装与配置

### 安装后样式不生效？

使用 npm 包时，在应用入口引入预编译的样式表。

```ts
// main.ts
import 'brutx-ui-vue/style.css'
```

通过 CLI 安装源码时，检查应用是否引入了 `components.json` 中 `tailwind.css` 指定的全局 CSS，并确认 Tailwind 处理了该文件且加载了 BrutxUI 令牌。参见 [Vite 安装指南](./installation-vite)。

### 与 Tailwind CSS 冲突？

npm 包提供已编译的样式表。通过 CLI 安装源码时，需要在宿主项目配置 Tailwind CSS v4。主题或样式重置影响组件外观时，可检查组件的计算样式与全局样式的加载顺序。

---

## 组件使用

### 如何自定义主题？

通过覆盖 CSS 变量实现主题定制：

```css
:root {
  --brutal-primary: #ff6b6b;
  --brutal-secondary: #4ecdc4;
  --brutal-border-width: 3px;
  --brutal-shadow-offset-x: 4px;
  --brutal-shadow-offset-y: 4px;
}
```

详见 [主题定制指南](/guide/theme)。

### 组件支持哪些主题预设？

[主题指南](./theme)介绍内置预设以及怎样将它们应用到整页或局部。局部预设可以直接使用对应的 CSS 类。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue'
</script>

<template>
  <div class="theme-pastel">
    <Button>柔和风格按钮</Button>
  </div>
</template>
```

### 组件支持国际化吗？

可通过插件配置全局语言，也可在父组件中用 `provideLocale` 为后代设置语言。动态切换见[国际化指南](./locale)。

```ts
import { provideLocale, en } from 'brutx-ui-vue'

// 在根组件的 setup 中为后代提供英文
provideLocale(en)
```

在组件中获取当前语言：

```ts
import { useLocale } from 'brutx-ui-vue'

const { locale, t } = useLocale()
// t('submitButton.submitting') 获取本地化文本
```

---

## CLI 工具

### `pnpm dlx brutx-vue add` 报错？

确保在项目根目录下执行，且项目已初始化（`components.json` 存在）。如果未初始化，先运行：

```bash
pnpm dlx brutx-vue init
```

注册表无法访问时，如果团队有可用的镜像，可显式指定对应地址。

```bash
pnpm dlx brutx-vue add button -r https://your-registry-url
```

### 如何查看哪些组件有可用更新？

运行 `pnpm dlx brutx-vue@latest update --dry-run` 预览有更新的组件，或使用 `pnpm dlx brutx-vue@latest diff` 查看详细的行级差异。确认后用 `pnpm dlx brutx-vue@latest update` 一键更新。

### 组件安装后想删除怎么办？

运行 `pnpm dlx brutx-vue@latest remove <component>` 即可。先用 `--dry-run` 查看会移除哪些已登记文件。已无归属和源码引用的共享文件，CLI 会提示是否一起清理。

### 项目配置出问题了怎么排查？

先运行 `pnpm dlx brutx-vue@latest doctor` 查看诊断。可用 `doctor --category config` 检查项目配置，在 `components.json` 中修正无效字段。其余问题有对应修复项时，先用 `doctor --fix --dry-run` 预览改动，再应用。

---

## 构建与部署

### 打包体积过大？

先查看生产构建中的 JavaScript 与 CSS 体积。需要限制导入可达的 JavaScript 模块范围时，可使用 `brutx-ui-vue/button` 等公开子路径。样式表仍是公共资源。参见[性能优化建议](./best-practices/performance)。

### 加载包时提示依赖缺失？

Node.js 直接加载 npm ESM 根入口时，确保能解析 `@lucide/vue`、`embla-carousel-vue` 和 `vee-validate`，根入口会静态加载使用这些包的模块。使用打包器时，实际所需的依赖取决于导入入口、使用的组件和构建保留的导入链。

按功能补充依赖，例如 Calendar 使用 `v-calendar`，VirtualScroll 使用 `@tanstack/vue-virtual`。CLI 源码项目按实际安装的组件和 CLI 给出的依赖提示处理。

### SSR 渲染问题？

分别检查服务端渲染与浏览器水合。两端首次渲染应使用相同的数据、语言和主题状态。业务代码读取 `window` 或 `document` 时，将该操作移到挂载后。确实依赖浏览器渲染的子树，可用宿主框架的客户端渲染边界隔离。

库内 SSR 冒烟测试覆盖 ScratchCard、Tour 和 SketchyChart 的服务端渲染。请在实际宿主中验证水合和交互。主题配置见 [SSR 手动初始化](./theme#ssr-手动初始化)。

---

## 其他问题

### 如何参与贡献？

请阅读 [贡献指南](/guide/contributing)。

### 在哪里报告 Bug？

在 [GitHub Issues](https://github.com/lidaixingchen/brutxui-vue3/issues) 提交问题，请包含：

1. 复现步骤
2. 期望行为与实际行为
3. 环境信息（Vue 版本、浏览器、操作系统）
4. 最小复现链接（推荐使用 StackBlitz）
