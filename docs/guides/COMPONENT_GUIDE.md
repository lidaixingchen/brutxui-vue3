# 组件开发指南

新增组件从本文的开发与同步流程开始。修改已有组件时，按改动查阅原语、样式、数据流或组合式函数约定。

## 组件约定

### 1. 语法与原语规范 (Syntax & Primitives)

- **Props 声明**：统一采用 `<script setup lang="ts">` 配合 `defineProps<T>()` + `withDefaults()`。
- **严格模板检查**采用 `vueCompilerOptions.strictTemplates`。透传给原生元素的属性应按目标元素声明。组件通过 `$attrs` 转交的属性可在 Props 接口中用 `extends /* @vue-ignore */` 继承对应类型，保留调用方类型检查和运行时透传。原语上的 `data-*` 属性与带修饰符的原生监听器可用 [NativeElementAttributes](../../packages/ui/src/lib/native-element-attributes.ts) 校验后通过 `v-bind` 传入。
- **示例绑定**按组件公开的模型类型声明。单选、多选和范围共用同一模型时，可通过 `ComponentProps<typeof 组件>['modelValue']` 取得值类型，再按实际值区分展示逻辑。源码与文档站分别运行 `pnpm --filter brutx-ui-vue typecheck:source` 和 `pnpm --filter docs typecheck:source`。构建产物后运行 `pnpm --filter brutx-ui-vue test:types` 和 `pnpm test:docs:site`，覆盖包声明、双语示例和站点交互。
- **无障碍原语**：始终使用 `reka-ui` 实现无障碍无头原语。
- **原生字段属性**：包含输入控件的包装组件将 `id`、`name`、`required` 及原生和 ARIA 属性绑定到实际交互控件；外壳样式由组件的 `class` 管理。通过 `FormData`、原生必填校验及实际计算名称验证属性传递。
- **原生表单重置**由 Switch、Toggle、ToggleGroup、Checkbox 和 NumberInput 共用的 [表单重置模块](../../packages/ui/src/lib/native-form-reset.ts) 处理。非受控字段恢复挂载时的默认值，受控字段使用父组件给定的值。重置被取消时保留当前编辑值。可在 `form.reset()` 返回时读取 `FormData` 和 `checkValidity()`，再等待 Vue 更新，核对可见状态。
- **名称来源优先级**：`aria-labelledby`、显式 `aria-label`、原生关联或包裹式 Label、默认文案依次生效。允许从内容命名的角色可使用隐藏文本回退；`combobox` 等要求作者提供名称的角色使用低优先级 `title` 回退，并在文档说明其原生悬停提示。表单隐藏字段须与选中值、禁用状态同步。
- **统一导出与生成**：在 `packages/ui/api-contract.ts` 登记公开符号、子路径、模块归属与安装关联，通过 `pnpm --filter brutx-ui-vue generate` 生成根入口、组件入口及 exports。源码扫描负责依赖闭包，公开选择由契约负责。测试文件遵循 `${kebabName}.test.ts` 命名规范，迁移与消费方式见 [公开 API 迁移指南](API_MIGRATION.md)。
- **树结构统一模型**：涉及树形数据结构的组件（如 TreeView、TreeSelect）必须统一使用 `@/types/tree` 的 `TreeNode<T>` 与 `SelectionMode`，树节点接口在共享模块维护。
- **复用库内组件**：已有对应组件时必须复用，例如 `Button`、`Select`、`Badge` 与 `Input`。特殊 ARIA 角色、内联图标切换等没有对应组件时可使用原生元素。
- **定价区单一主实现**：一次性价格与订阅切换由 `PricingSection` 提供。定价能力统一在该组件扩展。

### 2. 样式与扫描契约 (Styling & Scan Contracts)

- **变体隔离**：变体逻辑提取到同目录 `*-variants.ts`，使用 CVA 定义并由组件 `import` 引入，不得在 `.vue` 内联定义。
- **层级标尺与浮层语义规范**：所有弹窗、抽屉、下拉、气泡、提示及遮罩必须统一使用全局语义 `z-*` 类名（`z-dropdown`, `z-dialog`, `z-popover`, `z-tooltip`, `z-toast`, `z-loading` 等），禁止手写 `z-50` 或任意值 `z-[9999]`（规则见 [VISUAL_SYSTEM.md](VISUAL_SYSTEM.md) R9）。
- **完整类名字面量（@source 契约）**：每个类名必须能作为完整字面量被 `@source` 扫描，产物 CSS 的类名须出现在非测试源码中。可以从封闭常量表选取完整类名后传给 `cn()`，例如 `shared-input-variants` 的 `validationBorderColors[variant]`。用 `check:class-literals` 检查类名中的动态拼接。
- **类名合并规范**：用 `computed()` 包裹 `cn(...)` 派生最终类名，模板只绑定计算结果。
- **变体键命名统一**：变体键 `danger` 是统一惯例（alert/badge/button/checkbox/counter/progress/radio-group/switch/tags-input/timeline）：语义键 `danger` 映射 `brutal-destructive` token，勿重命名。
- **共享变体波及面**：`input`/`textarea`/`number-input`/`hardcore-input` 共享 `shared-input-variants`；`checkbox`/`switch` 共享 `formToggleVariantColors`（组件专用的选中态前景色在组件中合并）。`dialog` 与 `alert-dialog` 的共同交互行为需同步修改。

### 3. 视觉与交互行为 (Visual & Interaction Rules)

- **焦点指示规范**：按 [视觉系统 R7](VISUAL_SYSTEM.md#r7-焦点指示体系-focus-ring) 应用焦点样式。
  - 统一引用 `@/lib/utils` 的 `FOCUS_RING_CLASSES`；
  - `focus-within` 容器（input/number-input/tags-input/command）用同款 `focus-within:ring-*` 变体并配 `focus-within:outline-hidden`；
  - 紧凑控件（data-table ColumnFilter）保留 `focus-visible:ring-1`（配合 `outline-hidden`）；
  - 由 `focus-within` 容器承载焦点时，可在内层 input 或 textarea 使用 `outline-none`。焦点可见性和强制颜色模式规则见 [Tailwind v4 机制说明](TAILWIND_V4_MECHANISMS.md) §1。
- **过渡声明规范**：按互动中实际变化的属性选用过渡工具类。
  1. 位移、阴影与颜色一起过渡时可用 `transition-all`；
  2. 仅 Tailwind 位移与阴影时，用 `transition-[translate,box-shadow]`；
  3. 位移/阴影+颜色时显式列出全部变化属性（breadcrumb 的 `transition-[translate,box-shadow,background-color]`；Tailwind 位移工具使用独立的 `translate` 属性）；
  4. opacity 变化用 `transition-opacity`（`transition-colors` 不过渡 opacity）。

每个交互元素只声明一份过渡。`cn()` 合并同组的 `transition-all` 与 `transition-[...]` 时，后传入的类覆盖前者。覆盖已有过渡类时，使用包含所有变化属性的工具类。合并机制见 [Tailwind v4 机制说明](TAILWIND_V4_MECHANISMS.md) §2。

### 4. 国际化与数据流 (i18n & Data Flow)

- **文本默认值与优先级**：文本 props 默认值设为 `undefined`，通过 `useLocale()` 的 `t()` 函数提供默认文本；优先级链为 `props > t() > zh-CN 回退`。
- **翻译函数调用**：可翻译文本使用 `t('componentName.key')` 访问，含插值的使用 `t('key', { param: value })`。
- **表单向导的受控值**：`FormWizard` 用父组件回传的 `modelValue` 校验步骤、决定导航，并将该值用于 `complete` 事件。同一轮的多个字段增量依次合并到已回传的值。测试应覆盖父组件接受、改写或拒绝更新，以及步骤按稳定 `id` 重排的情况。
- **复合过滤条件数据流**：多输入构成一个过滤条件（DataTable 模式）时，子组件发出增量，清空时传 `null`。父级按列使用函数式更新，子组件始终以父级回传的过滤条件为准，以便外部设置即时生效。

### 5. 组合式函数状态契约 (Composable State Contract)

- **只读返回值边界**：Composable 内部保留可变状态，对外返回的状态必须用 Vue 的 `readonly()` 做运行时包装。类型标注使用 Vue 的 `DeepReadonly<Ref<T>>` 表示集合、数组与对象，基础标量用 `Readonly<Ref<T>>`。
- **模块级单例状态**：模块级状态须拆分为「内部可变 ref + 导出的 readonly 视图」，避免内部写入也被拦截。
- **公开可配置状态与豁免**：
  - 属于公开配置或组件双向绑定的状态（如 `v-model` 绑定、`defineExpose` 供编程控制的属性如 `Combobox.searchQuery`）豁免只读约束。
  - `useDialogGeometry` 的 `position` 和 `size` 保持只读。外部通过 `setPosition` 和 `setSize` 直接设置有限数值，指针拖动和缩放应用边界约束。

### 6. 处理 AI 审查报告 (AI Code Review Handling)

收到 `.ocr-reports/*.md` 等审查报告后，依据设计契约、调用路径和实际行为核实问题。测试名称、注释及断言可帮助定位设计意图。

- 行为符合已确认的契约时，在交付说明中记录适用条件和验证依据。
- 行为偏离契约时，修复源码并更新相关断言。
- 仍然有效的 API 限制可在对应代码处说明条件和影响。

## 共享交互变体使用契约

组件交互动效（按压位移、持久按下、高亮反馈等）统一由 `@/lib/brutal-interaction-variants` 提供，开发组件时须遵守以下使用契约：

- **完整类名字面量（@source 扫描）**：交互变体沿用第 2 节的完整类名字面量约定（机制见 [TAILWIND_V4_MECHANISMS.md](TAILWIND_V4_MECHANISMS.md) §4）。
- **状态语义分界**：
  - *瞬态按压反馈*（点击即走）：外框承担按压反馈时复用 `brutalPress`（位移 + 去影）；Switch 等组件按 [视觉系统 R4](VISUAL_SYSTEM.md#r4-按压反馈-press-feedback) 的例外规则处理；
  - *持久激活态*（如 `data-[state=on]` / selected）：必须复用 `brutalPressedState` 或 `brutalPressedStateOn`；
  - *高亮状态下的实体按压*：高亮元素仍需按压位移时，使用 `brutalHighlightPress` 的复合选择器，以 `(0,3,0)` 特异度覆盖高亮态。集合选项行保持几何稳定，遵循 [视觉系统 R5](VISUAL_SYSTEM.md#r5-悬停反馈-hover-feedback)。

## 视觉系统

边框、阴影、按压、焦点及浮层等规则见 [视觉系统指南](VISUAL_SYSTEM.md)。变体的组织方式见 [CVA 变体声明规范](CVA.md)。

## 注册表模式

注册表是**生成式**的：`packages/ui/scripts/prebuild-scan.ts` 通过 AST 扫描 `packages/ui/src/components/` 自动生成 `packages/ui/registry-manifest.json`（组件文件清单）；`packages/registry/scripts/build-registry.ts` 读取该清单与 `packages/shared/src/component-metadata.ts` 中的人工元数据，合并后从源码读取、重写导入路径、提取依赖，自动生成 `packages/registry/registry/*.json` 和 `index.json`。这些 JSON 产物不纳入版本控制，由 CI 在发布时从源码构建并上传到 GitHub Release。组件必须在源数据中登记，才能进入索引并通过 CLI 安装。

- 新增组件时运行根目录脚手架，同时登记元数据与 `packages/ui/api-contract.ts`，再由统一 `generate` 生成投影。Registry 使用同一公开契约构造 index，内部 helper、共享类型与运行时依赖随源码闭包交付；构建后运行 `pnpm --filter brutx-registry-vue validate`。
- `pnpm --filter brutx-registry-vue validate` 先校验落盘条目、索引、发布清单及 SBOM，再从当前源码编译并比较条目和索引的完整 JSON。它同时检查公开入口、组件元数据和双语文档站资源。快照细节见 [生成与构建机制](../architecture/生成与构建机制.md#registry-产物)。

## 组件开发与同步生命周期 (Workflow Checklist)

新增组件时，提交前按下表同步并校验。为现有组件新增 composable 或修改公共依赖时，按影响范围执行相关步骤。

| 顺序 | 阶段 | 操作 / 运行命令 | 说明 / 验证方式 |
| --- | --- | --- | --- |
| 1 | **脚手架生成与元数据登记** | 根目录下运行 `pnpm generate:component` | 建立骨架、登记元数据与 API 意图；失败时回滚本次写入 |
| 2 | **生成投影** | 在根目录下运行 `pnpm --filter brutx-ui-vue generate` | 生成依赖清单、公共入口、exports 和令牌，使用 `-- --check` 只读比较 |
| 3 | **编译注册表** | 在根目录下运行 `pnpm --filter brutx-registry-vue build` | 编译组件 JSON，可用 `pnpm --filter brutx-registry-vue validate` 验证 |
| 4 | **国际化检查** | 运行 `pnpm check:i18n:strict` | 严格校验中英文国际化 key 的镜像对称性 |
| 5 | **本地局部自检** | ① 对修改文件运行 `pnpm exec eslint <changed-files> --fix`<br>② 对修改的子包运行类型检查（如 `pnpm --filter brutx-ui-vue typecheck`） | 按变更范围运行局部测试、Lint 和类型检查 |
| 6 | **编写演示组件** | 在 `apps/docs/.vitepress/theme/components/demos/` 目录下创建 `{ComponentName}Demo.vue` | 遵循 `PascalCaseDemo.vue` 命名规范，由 `import.meta.glob` 自动发现注册，无需手写 `index.ts` 注册 |
| 7 | **编写文档与 API 语义** | 在 apps/docs/components/ 和 apps/docs/en/components/ 维护双语页面；在 apps/docs/.vitepress/api-content/{slug}.ts 为公开组件成员逐项补齐中英文语义；组件成员表使用 ComponentApi，函数式容器页按 COMPONENT_DOC_TEMPLATE.md 声明函数入口和方法，手写保留数据类型、组合式函数、原语说明和业务示例 | 源码维护中文成员注释，API 语义不得以中文回退英文；组件 API 组运行 pnpm --filter brutx-ui-vue docs:manifest:check --groups=<slug>，函数式页面由 pnpm check:docs 校验 |
| 8 | **文档侧边栏** | 侧边栏由 `sidebar-generator.ts` 基于 `COMPONENTS` 自动派生 | 无需手动维护中文名字典，可通过 `pnpm --filter docs build` 验证文档构建 |
| 9 | **更新技能资料** | 按 [技能维护指南](../../skills/README.md) 同步组件、函数和用法，再运行 `pnpm generate:skill` | 核对索引中的入口、安装名和分册链接 |
| 10 | **文档检查** | 运行 `pnpm check:docs` | 检查双语组件文档覆盖和页面章节等约定。公开符号、导入与使用示例还需按对应入口核对 |
