# 组件开发指南

## 组件约定

### 1. 语法与原语规范 (Syntax & Primitives)

- **Props 声明**：统一采用 `<script setup lang="ts">` 配合 `defineProps<T>()` + `withDefaults()`。
- **无障碍原语**：始终使用 `reka-ui` 实现无障碍无头原语。
- **原生字段属性**：包含输入控件的包装组件将 `id`、`name`、`required` 及原生和 ARIA 属性绑定到实际交互控件；外壳样式由组件的 `class` 管理。通过 `FormData`、原生必填校验及实际计算名称验证属性传递。
- **原生表单重置**由 Switch、Toggle、ToggleGroup、Checkbox 和 NumberInput 共用的 [表单重置模块](../../packages/ui/src/lib/native-form-reset.ts) 处理。非受控字段恢复挂载时的默认值，受控字段使用父组件给定的值。重置被取消时保留当前编辑值。可在 `form.reset()` 返回时读取 `FormData` 和 `checkValidity()`，再等待 Vue 更新，核对可见状态。
- **名称来源优先级**：`aria-labelledby`、显式 `aria-label`、原生关联或包裹式 Label、默认文案依次生效。允许从内容命名的角色可使用隐藏文本回退；`combobox` 等要求作者提供名称的角色使用低优先级 `title` 回退，并在文档说明其原生悬停提示。表单隐藏字段须与选中值、禁用状态同步。
- **统一导出与生成**：在 `packages/ui/api-contract.ts` 登记公开符号、子路径、模块归属与安装关联，通过 `pnpm --filter brutx-ui-vue generate` 生成根入口、组件入口及 exports。源码扫描负责依赖闭包，公开选择由契约负责。测试文件遵循 `${kebabName}.test.ts` 命名规范，迁移与消费方式见 [公开 API 迁移指南](API_MIGRATION.md)。
- **树结构统一模型**：涉及树形数据结构的组件（如 TreeView、TreeSelect）必须统一使用 `@/types/tree` 的 `TreeNode<T>` 与 `SelectionMode`，严禁在组件内部发明私有树节点接口或重复定义 `TreeSelectTreeNode` 等历史别名。
- **优先复用库内组件**：创建或修改组件时，优先复用现有 BrutxUI 组件，禁止用 native HTML 元素替代已有组件（如用 `Button` 而非 `<button>`、`Select` 系列而非 `<select>`/`<option>`、`Badge` 而非手写 badge `<div>`、`Input` 而非 `<input>`），防止重复造轮子；仅在特殊 ARIA 角色、内联图标切换等无对应组件的场景下方可使用 native 元素。
- **定价区单一主实现**：`PricingSection` 是定价区唯一主实现，支持一次性价格与订阅切换；定价能力一律扩展 `PricingSection`，禁止新增或维护第二套定价逻辑。

### 2. 样式与扫描契约 (Styling & Scan Contracts)

- **变体隔离**：变体逻辑提取到同目录 `*-variants.ts`，使用 CVA 定义并由组件 `import` 引入，不得在 `.vue` 内联定义。
- **层级标尺与浮层语义规范**：所有弹窗、抽屉、下拉、气泡、提示及遮罩必须统一使用全局语义 `z-*` 类名（`z-dropdown`, `z-dialog`, `z-popover`, `z-tooltip`, `z-toast`, `z-loading` 等），禁止手写 `z-50` 或任意值 `z-[9999]`（规则见 [VISUAL_SYSTEM.md](VISUAL_SYSTEM.md) R9）。
- **完整类名字面量（@source 契约）**：始终通过 `cn()` 合并类——禁止把运行时值插值进类名（每个完整类名必须是可被 `@source` 扫描的源码字面量，由 `check:class-literals` 门禁强制，测试文件不得成为产物 CSS 的字面量来源）；从封闭常量表选取完整字面量再与静态片段组合（如 shared-input-variants 的 `validationBorderColors[variant]`）属合法例外，不算拼接。
- **类名合并规范**：用 `computed()` 包裹 `cn(...)` 派生最终类名，模板统一绑定计算结果；严禁在 `<template>` 内联直接调用 `cn()`。这作为全库编码规范，保障响应式依赖追踪与模板纯粹性。
- **变体键命名统一**：变体键 `danger` 是统一惯例（alert/badge/button/checkbox/counter/progress/radio-group/switch/tags-input/timeline）：语义键 `danger` 映射 `brutal-destructive` token，勿重命名。
- **共享变体波及面**：`input`/`textarea`/`number-input`/`hardcore-input` 共享 `shared-input-variants`；`checkbox`/`switch` 共享 `formToggleVariantColors`（改选中态前景色在组件侧拼接，不动共享）；`dialog`/`alert-dialog` 是镜像组件，行为改动需同步。

### 3. 视觉与交互行为 (Visual & Interaction Rules)

- **焦点指示规范**：统一用 Ring 表达，规则以 [VISUAL_SYSTEM.md](VISUAL_SYSTEM.md) R7 为单一权威。本规则补充组件应用要点：
  - 统一引用 `@/lib/utils` 的 `FOCUS_RING_CLASSES`；
  - `focus-within` 容器（input/number-input/tags-input/command）用同款 `focus-within:ring-*` 变体并配 `focus-within:outline-hidden`；
  - 紧凑控件（data-table ColumnFilter）保留 `focus-visible:ring-1`（配合 `outline-hidden`）；
  - 禁止在承载焦点指示的元素上误加 `outline-none`；
  - 合法例外仅一种：focus-within 容器包裹的内层 input 可用 `outline-none` 抑制自身 UA 环（机制与例外见 [TAILWIND_V4_MECHANISMS.md](TAILWIND_V4_MECHANISMS.md) §1）；
  - 非标 ring 类由 CI 门禁 `check:deprecated`（白名单模式）拦截。
- **过渡声明规范**：只声明实际变化的属性——
  1. 交互反馈默认 `transition-all`（位移+阴影+颜色统一过渡，全库多数派惯例而非强制）；
  2. 仅位移/阴影时用共享变体 `transition-[transform,box-shadow]`（`brutalPressWithTransition`/`brutalHoverLiftWithTransition`）；
  3. 位移/阴影+颜色时显式列出全部变化属性（breadcrumb 的 `transition-[translate,box-shadow,background-color]`；Tailwind 位移工具使用独立的 `translate` 属性）；
  4. opacity 变化用 `transition-opacity`（`transition-colors` 不过渡 opacity）。

> [!WARNING]
> **twMerge 同组静默移除陷阱**
> `transition-all` 与 `transition-[...]` 属同一组，`cn()` 拼接时先写者被**静默移除**、以后写者为准（机制见 [TAILWIND_V4_MECHANISMS.md](TAILWIND_V4_MECHANISMS.md) §2）——同一交互元素只声明一份 transition；组件侧声明与共享变体（WithTransition）拼接冲突时，删组件侧死类或用完整属性列表的任意值过渡覆盖。

### 4. 国际化与数据流 (i18n & Data Flow)

- **文本默认值与优先级**：文本 props 默认值设为 `undefined`，通过 `useLocale()` 的 `t()` 函数提供默认文本；优先级链为 `props > t() > zh-CN 回退`。
- **翻译函数调用**：可翻译文本使用 `t('componentName.key')` 访问，含插值的使用 `t('key', { param: value })`。
- **表单向导的受控值**：`FormWizard` 用父组件回传的 `modelValue` 校验步骤、决定导航，并将该值用于 `complete` 事件。同一轮的多个字段增量依次合并到已回传的值。测试应覆盖父组件接受、改写或拒绝更新，以及步骤按稳定 `id` 重排的情况。
- **复合过滤条件数据流**：多输入构成一个过滤条件（DataTable 模式）时，子组件 emit 增量（空值传 null）、父级按列函数式合并；严禁使用本地 draft 常驻（违反单向数据流，外部程序化设置会与 draft 冲突）。

### 5. 组合式函数状态契约 (Composable State Contract)

- **只读返回值边界**：Composable 内部状态可变，但向外导出的返回值边界必须使用 `readonly()` 运行时包装；集合、数组与对象类型标注使用 `DeepReadonly<Ref<T>>`，基础标量使用 `Readonly<Ref<T>>`。
- **模块级单例状态**：模块级状态须拆分为「内部可变 ref + 导出的 readonly 视图」，避免内部写入也被拦截。
- **公开可配置状态与豁免**：
  - 属于公开配置或组件双向绑定的状态（如 `v-model` 绑定、`defineExpose` 供编程控制的属性如 `Combobox.searchQuery`）豁免只读约束。
  - `useDialogGeometry` 的 `setPosition` 与 `setSize` 属于外部几何直接设定，不强制 clamp（clamp 仅在用户鼠标/触摸交互路径强制生效）。

### 6. 处理 AI 审查报告 (AI Code Review Handling)

面对 `.ocr-reports/*.md` 等工具审查结论时，严格基于设计契约与第一性原理判断：
- **测试固化设计意图 → 不改代码**：测试名或注释明确声明设计意图（如 `intentionally`、`by design`），属于刻意架构选择，在交付说明中说明理由。
- **测试固化缺陷行为 → 修复源码并更新断言**：测试仅是对偶发异常路径的记录且无设计意图，若报告指出的确系缺陷，应修复代码并同步修改测试。
- **已知架构局限**：真实 API 局限且暂无破坏式重构计划时，应在代码中明确注释为已知限制，严禁拿测试当挡箭牌。
## 共享交互变体使用契约

组件交互动效（按压位移、持久按下、高亮反馈等）统一由 `@/lib/brutal-interaction-variants` 提供，开发组件时须遵守以下使用契约：

- **完整类名字面量（@source 扫描）**：禁止在类名内部动态插值（如 ``active:translate-x-[${val}]``），每个完整类名必须是可静态扫描的字面量（机制见 [TAILWIND_V4_MECHANISMS.md](TAILWIND_V4_MECHANISMS.md) §4）。
- **状态语义分界**：
  - *瞬态按压反馈*（点击即走）：外框承担按压反馈时复用 `brutalPress`（位移 + 去影）；Switch 等组件按 [视觉系统 R4](VISUAL_SYSTEM.md#r4-按压反馈-press-feedback) 的例外规则处理；
  - *持久激活态*（如 `data-[state=on]` / selected）：统一复用 `brutalPressedState` 或 `brutalPressedStateOn`，严禁在组件内手抄内联 fallback 字面量；
  - *高亮项按压反馈*（如 command / select 选项）：使用复合变体 `brutalHighlightPress`（特异度 `(0,3,0)` 压过持久态以保持点击反馈）。

## Neo-Brutalist 视觉系统

详见 [VISUAL_SYSTEM.md](VISUAL_SYSTEM.md)，包含设计令牌、视觉规则、Tailwind 工具类、主题预设和反模式。

## 注册表模式

注册表是**生成式**的：`packages/ui/scripts/prebuild-scan.ts` 通过 AST 扫描 `packages/ui/src/components/` 自动生成 `packages/ui/registry-manifest.json`（组件文件清单）；`packages/registry/scripts/build-registry.ts` 读取该清单与 `packages/shared/src/component-metadata.ts` 中的人工元数据，合并后从源码读取、重写导入路径、提取依赖，自动生成 `packages/registry/registry/*.json` 和 `index.json`（**这些产物不入库**，git 不跟踪，发布时由 CI 基于最新源码构建并上传为 GitHub Release 资产）。**不要手动编写 registry JSON**——未在 `COMPONENTS` 中登记的组件不会进入 `index.json`，CLI 也无法安装。

- 新增组件时运行根目录脚手架，同时登记元数据与 `packages/ui/api-contract.ts`，再由统一 `generate` 生成投影。Registry 使用同一公开契约构造 index，内部 helper、共享类型与运行时依赖随源码闭包交付；构建后运行 `pnpm --filter brutx-registry-vue validate`。
- `pnpm --filter brutx-registry-vue validate` 先校验落盘条目、索引、发布清单及 SBOM，再从当前源码编译并比较条目和索引的完整 JSON。它同时检查公开入口、组件元数据和双语文档站资源。快照细节见 [生成与构建机制](../architecture/生成与构建机制.md#registry-产物)。

> [!IMPORTANT]
> **CI 强制检查**
> `validate` 脚本会扫描 `packages/ui/src/components/` 下所有目录，与 `COMPONENT_METADATA` 比对。未登记的组件会导致 CI 失败，必须先登记再提交。

## 组件开发与同步生命周期 (Workflow Checklist)

当新增组件、为已有组件新增 composable、或者对公共依赖进行修改时，在 `git commit` 本地提交前，必须按照以下顺序同步并校验（**严禁全局重型自检**，以节省开发机资源）：

| 顺序 | 阶段 | 操作 / 运行命令 | 说明 / 验证方式 |
| --- | --- | --- | --- |
| 1 | **脚手架生成与元数据登记** | 根目录下运行 `pnpm generate:component` | 建立骨架、登记元数据与 API 意图；失败时回滚本次写入 |
| 2 | **生成投影** | 在根目录下运行 `pnpm --filter brutx-ui-vue generate` | 生成依赖清单、公共入口、exports 和令牌，使用 `-- --check` 只读比较 |
| 3 | **编译注册表** | 在根目录下运行 `pnpm --filter brutx-registry-vue build` | 编译组件 JSON，可用 `pnpm --filter brutx-registry-vue validate` 验证 |
| 4 | **国际化检查** | 运行 `pnpm check:i18n:strict` | 严格校验中英文国际化 key 的镜像对称性 |
| 5 | **本地局部自检** | ① 对修改文件运行 `pnpm exec eslint <changed-files> --fix`<br>② 对修改的子包运行类型检查（如 `pnpm --filter brutx-ui-vue typecheck`） | **核心**：仅自检被修改的文件或子包，严禁全局重型自检以节省资源 |
| 6 | **编写演示组件** | 在 `apps/docs/.vitepress/theme/components/demos/` 目录下创建 `{ComponentName}Demo.vue` | 遵循 `PascalCaseDemo.vue` 命名规范，由 `import.meta.glob` 自动发现注册，无需手写 `index.ts` 注册 |
| 7 | **编写文档与 API 语义** | 在 apps/docs/components/ 和 apps/docs/en/components/ 维护双语页面；在 apps/docs/.vitepress/api-content/{slug}.ts 为公开组件成员逐项补齐中英文语义；组件成员表使用 ComponentApi，函数式容器页按 COMPONENT_DOC_TEMPLATE.md 声明函数入口和方法，手写保留数据类型、组合式函数、原语说明和业务示例 | 源码维护中文成员注释，API 语义不得以中文回退英文；组件 API 组运行 pnpm --filter brutx-ui-vue docs:manifest:check --groups=<slug>，函数式页面由 pnpm check:docs 校验 |
| 8 | **文档侧边栏** | 侧边栏由 `sidebar-generator.ts` 基于 `COMPONENTS` 自动派生 | 无需手动维护中文名字典，可通过 `pnpm --filter docs build` 验证文档构建 |
| 9 | **更新 AI 技能** | 在 `skills/brutxui/SKILL.md` 中同步新组件和函数 | 便于后续 AI Agent 能够识别并合理复用 |
| 10 | **约定引用校验** | 运行 `pnpm check:docs` | 校验 guide/skills 无已删除符号引用，登记组件均有中英文文档 |
