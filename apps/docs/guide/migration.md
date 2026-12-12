# 迁移指南

根据当前版本与目标版本查看变更，然后验证业务实际使用的导入和交互。

---

## 概述与版本兼容性

`0.x` 版本升级可能改变公开 API 和行为。具体版本的变更见 [UI 变更日志](https://github.com/lidaixingchen/brutxui-vue3/blob/main/packages/ui/CHANGELOG.md)与 [CLI 变更日志](https://github.com/lidaixingchen/brutxui-vue3/blob/main/packages/cli/CHANGELOG.md)。通过 CLI 安装源码的项目，可用 [CLI 更新流程](./cli#brutx-vue-update)预览变更并检查冲突。

| 变更模块 | 变更性质 | 影响范围 | 适用/引入版本 |
| --- | --- | --- | --- |
| **公开 API 契约收敛** | 结构优化 | 根入口导出的符号范围，子路径导入规则 | `v0.10.0+` |
| **Props 类型推导** | 推荐实践 | 组件 Props 类型定义方式 | `v0.10.0+` |
| **选择器内部 Helper** | 移除/收敛 | `useClearableSelection` 等内部函数 | `v0.10.0+` |
| **按钮动效（Glitch）控制** | 行为变更 | `Button` 特效属性与实例播放 | `v0.9.0+` |
| **CLI 源码安装类型落位** | 目录规范 | 源码安装模式下的共享类型生成路径 | `v0.9.0+` |
| **样式与产物消费** | 架构说明 | 子路径导入与样式文件分发边界 | 全版本 |

---

## 一、 公开 API 契约与规范导入

BrutxUI 采用统一的公开契约（API Contract）进行模块声明与导出投影。

### 1. 根入口与子路径

- **根入口 (`brutx-ui-vue`)**：导出基础通用组件（如 `Button`、`Card`、`Badge`）、通用 variants 与无头工具函数。
- **具名子路径 (`brutx-ui-vue/<module>`)**：用于加载复合组件（如 `Combobox`、`TreeSelect`、`Cascader`、`DataTable` 等）及其专属业务类型与变体，亦用于独立 Composable（如 `brutx-ui-vue/useReducedMotion`）。

<<< @/.vitepress/examples/migration-api.ts#imports{ts}

组装对话框时，从 `reka-ui` 导入根节点与触发器，从 BrutxUI 导入带样式的内容组件。

```ts
import { DialogRoot, DialogTrigger } from 'reka-ui'
import { DialogContent, DialogDescription, DialogTitle } from 'brutx-ui-vue/dialog'
```

### 2. Props 类型推导最佳实践

如果原来导入 `ButtonProps` 等具名类型，可改用 `InstanceType<typeof Component>['$props']` 从组件推导。

<<< @/.vitepress/examples/migration-api.ts#props-inference{ts}

---

## 二、 选择器内部 Helper 收敛

### 变更背景

以下选择器辅助函数自 `v0.10.0` 起从 npm 公开入口移除。
- `useClearableSelection`
- `useSelectableTrigger`
- `useSelectionDisplayText`
- `useTransferPanelSelection`

### 迁移替代方案

使用 `Combobox`、`Cascader`、`TreeSelect` 或 `Transfer` 的 `v-model`、Props、插槽和事件管理选择状态。

<<< @/.vitepress/examples/migration-api.ts#selector-usage{ts}

> [!NOTE]
> `ComboboxOption`、`CascaderOption`、`CascaderValue`、`TreeNode`、`SelectionMode`、`TransferDataItem` 等核心业务数据契约类型仍然保持公开，请从对应的子路径导入。

---

## 三、 按钮特效显式控制与生命周期

### 变更说明

为按钮设置 `effect="glitch"`。默认的 `effect="none"` 下，`glitch-trigger="autoplay"` 和实例的 `play()` 方法均不会启动特效。按钮被禁用、处于加载状态、用户开启减弱动态效果，或组件在 `<KeepAlive>` 中停用时，特效暂停。卸载时释放特效资源。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue'
</script>

<template>
  <Button effect="glitch" glitch-trigger="autoplay">预览特效</Button>
</template>
```

对于动效敏感场景，推荐配合 `useReducedMotion` 组合式函数进行平稳降级：

<<< @/.vitepress/examples/migration-api.ts#reduced-motion{ts}

---

## 四、 CLI 源码安装模式下的共享类型

通过 CLI（`brutx-vue add <component>`）采用源码引入模式的项目：
- `components.json` 配置了 `sharedBase` 时，共享类型安装在该目录的 `types/` 子目录。
- 未配置 `sharedBase` 时，类型目录与 `aliases.composables` 解析出的目录同级。例如组合式函数位于 `src/composables/` 时，共享类型位于 `src/types/`。
- 升级源码组件前，用 `brutx-vue diff <组件>` 和 `brutx-vue update <组件> --dry-run` 查看上游变更与待处理的冲突。

---

## 五、 样式消费与性能成本

BrutxUI 的样式是**集中编译为单一样式表**进行交付的：
- 通过按需子路径导入（如 `import { Combobox } from 'brutx-ui-vue/combobox'`）可缩小该导入可达的 JavaScript 模块范围。产物体积以项目实际构建的结果为准。
- 在应用入口引入一次公共样式表。
  ```ts
  import 'brutx-ui-vue/style.css'
  ```
- 评估构建成本时，应将 JS 树摇成果与 CSS 样式表体积分别独立核算。
