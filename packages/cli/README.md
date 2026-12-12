# brutx-vue

将 BrutxUI 组件源码安装到 Vue 3 项目中。源码随项目一起提交和维护。

**[English](./README-en.md)**

## 初始化并添加 Button

建议使用 Node.js 24。使用 Node.js 22 时，请使用 22.13 或更高的 22.x 版本。进入已配置 Tailwind CSS 的 Vue 项目根目录，运行以下命令。

```bash
pnpm dlx brutx-vue@latest init
pnpm dlx brutx-vue@latest add button
```

`init` 生成 `components.json`、写入样式令牌并安装基础依赖。`add` 将 Button 及依赖的源码写入项目。默认 Vite 配置下，在页面中使用以下示例，并确保应用已加载初始化时配置的全局 CSS。

```vue
<script setup lang="ts">
import Button from '@/components/ui/button/Button.vue'
</script>

<template>
  <Button variant="primary">开始使用</Button>
</template>
```

要将 CLI 加为开发依赖，运行 `pnpm add -D brutx-vue`，再用 `pnpm exec brutx-vue <命令>` 执行。新项目可用 `pnpm dlx brutx-vue@latest create my-app` 创建。初始化预览、工作区中的安装位置与依赖归属见 [CLI 指南](https://lidaixingchen.github.io/brutxui-vue3/guide/cli)。

## 预览更新与恢复安装

```bash
pnpm dlx brutx-vue@latest update button --dry-run
pnpm dlx brutx-vue@latest update button
```

先核对预览，再执行更新。CLI 按文件执行三方合并。检查版本控制中的差异，并处理冲突标记或待恢复的文件。已登记文件在本地删除后默认保持缺失。从锁定版本切换到另一个版本时，需传入 `--across-versions`。

`add` 默认保留内容与注册表不同的现有文件。如果 `list` 将 Button 显示为 `partial`，用 `update button` 完成安装。需要移除组件时，先用 `remove button --dry-run` 检查将删除的文件。[更新、冲突处理与 CI 选项](https://lidaixingchen.github.io/brutxui-vue3/guide/cli#brutx-vue-update) · [移除组件](https://lidaixingchen.github.io/brutxui-vue3/guide/cli#brutx-vue-remove)

## 检查配置与诊断问题

```bash
pnpm dlx brutx-vue@latest list
pnpm dlx brutx-vue@latest doctor
```

`list` 查看本地安装状态，`doctor` 检查配置、CSS、别名和依赖。需要修复时，可先用 `doctor --fix --dry-run` 预览。组件信息可用 `info button` 查看，本地文件与注册表的差异可用 `diff button` 查看。[诊断选项](https://lidaixingchen.github.io/brutxui-vue3/guide/cli#brutx-vue-doctor)

自定义目录或别名时，修改初始化生成的 `components.json` 并核对 TypeScript 路径映射。`sharedBase` 指定共享文件的基础目录，`aliases.utils` 用于工具函数的导入引用。定位工具文件时需查看实际配置与生成路径。[配置字段说明](https://lidaixingchen.github.io/brutxui-vue3/guide/cli#完整配置项说明)

## Node.js 编程接口

将 `brutx-vue` 安装为项目依赖后，可以在 Node.js ESM 脚本中调用 `brutx-vue/api`。

```ts
import { diagnose } from 'brutx-vue/api'

const report = await diagnose({ cwd: process.cwd() })
console.log(report.summary)
```

编程接口也提供 `repair`、`generateProjectSbom` 和 `writeComponentFiles`。调用组件写入接口后，按需提交或回滚事务，以释放项目写锁。[编程接口说明](https://lidaixingchen.github.io/brutxui-vue3/guide/cli#编程接口)

## 许可证

基于 [MIT 许可证](../../LICENSE) 开源。
