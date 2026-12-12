# 分发与公开 API 契约

本文档详述 BrutxUI 的双轨分发模型（npm 依赖 vs. CLI 源码安装）、公开 API 契约设计原理、内部 Helper 边界划分与版本升级时的用户修改保护机制。

---

## 一、 职责与边界：双轨交付物对比

BrutxUI 针对不同使用场景提供两种互补的分发与交付形态：

| 维度 | 通道 A：npm 预构建依赖包 (`brutx-ui-vue`) | 通道 B：CLI 源码交付模式 (`brutx-vue`) |
| --- | --- | --- |
| **交付形态** | 编译后的 ESM Bundle (`dist/index.js`)、120+ 独立子路径模块、TypeScript 声明文件 (`dist/**/*.d.ts`)、声明映射与导航源码、全局聚合样式表 (`dist/styles.css`) | 原始 Vue 单文件组件 (`*.vue`)、TypeScript 变体文件 (`*-variants.ts`)、本地共享类型 (`types/*.ts`)、本地样式令牌与工具函数 |
| **安装方式** | `pnpm add brutx-ui-vue` | `npx brutx-vue add <component>` |
| **代码归属** | 位于 `node_modules`，属于外部第三方依赖 | 位于用户项目 `src/components/ui/`，属于项目自有源码 |
| **定制自由度** | 通过 Props、Slots、CSS 变量及变体 Class 进行配置 | 可直接修改组件模板结构、内部状态逻辑与 CVA 变体配置 |
| **升级维护模型** | 修改 `package.json` 版本号，包管理器统一锁版本 | 运行 `brutx-vue update` / `brutx-vue diff`，结合 AST 三方合并保护本地定制 |
| **依赖与包体积** | 引入 `node_modules` 依赖树，通过 Tree-shaking 消除未引用的组件 | 仅在用户项目中引入实际使用的依赖，零冗余组件包 |

---

## 二、 公开 API 契约架构

### 1. 单一事实来源：`api-contract.ts`

在 `packages/ui` 中，所有公共模块、具名导出与类型导出均由 [`packages/ui/api-contract.ts`](../../packages/ui/api-contract.ts) 显式声明，而非分散在各个源码文件中隐式导出。

- **模块层级划分**：
  - `foundation`：基础原子组件（`button`, `input`, `card`, `badge`, `dialog` 等）；
  - `composite`：复合交互组件（`combobox`, `tree-select`, `cascader`, `data-table` 等）；
  - `block`：预制区块模板（`brutalist-hero`, `pricing-section`, `auth-card` 等）；
  - `effect`：动效与视觉装饰（`glitch-text`, `card-3d`, `marquee` 等）；
  - `runtime/helper`：核心运行时工具与组合式函数（`useTheme`, `useReducedMotion`, `useLocale` 等）。
- **生成投影**：
  - 根入口 `packages/ui/src/index.ts`；
  - 各组件级入口 `packages/ui/src/components/<name>/index.ts`；
  - `package.json` 的 `exports` 映射清单；
  - 注册表构建元数据 `registry-manifest.json`。

`brutx-ui-vue/locales` 的入口实现位于 `packages/ui/src/locales/index.ts`。生成和检查命令双向核对该入口实际公开的值、类型与契约声明，包括 `mergeLocale` 和组件语言接口。

### 2. 导出收敛与内部 Helper 隔离

在组件演进过程中，部分专用逻辑被抽离为辅助函数：
- **公共 Composable**（如 `useReducedMotion`、`useTheme`、`useDialogGeometry`）：在 `api-contract.ts` 中显式登记，享有长期的语义化版本兼容性承诺。
- **内部专用 Helper**（如 `useClearableSelection`、`useSelectableTrigger`、`useSelectionDisplayText`、`useTransferPanelSelection`）：从 npm 公共导出中彻底隔离，不作为公共 API 暴露，避免库内部实现演进导致下游破坏性断裂。

### 3. npm 声明与源码导航

生产构建以 TypeScript 和 Vue 的源文件诊断为准，发现类型错误时报告源码位置并停止。产出的声明以 ESM 说明符链接包内模块，支持 TypeScript 的 `Bundler` 和 `NodeNext` 模块解析。

声明映射指向 `dist/sources/` 中对应的 TypeScript 和 Vue 生产源码。安装 npm 包后，支持声明映射的编辑器可从使用位置跳转到这些文件。该目录仅收录声明映射实际引用的生产源码，公开导入路径由 `package.json` 的 `exports` 定义。U1 在独立项目中安装候选 tarball，检查映射对应的源码是否随包交付、坐标能否定位代表性公开符号，并验证 `Bundler` 和 `NodeNext` 类型解析。

### 4. CLI 编程入口

`brutx-vue` 和 `brutx-vue/api` 公开相同的 [CLI API](../../packages/cli/src/api.ts)。`writeComponentFiles(context, items, options)` 接收 `ProjectContext`、注册表条目和可选写入选项。用 `ProjectContext.load(cwd)` 读取项目配置并解析文件系统与别名，也可用 `ProjectContext.load(cwd, { configOverride, fs })` 注入配置和文件系统。

文件写入使用项目事务。保留结果时调用 `await result.transaction?.commit()`，撤销时调用 `await result.rollback()`。直接写入和合并都在事务结束前持有项目写锁。同一项目需要分批写入时，可通过 `options.transaction` 传入由该项目上下文创建的事务，等待各批及底层写入完成后再提交或回滚。

写锁按真实项目路径协调。访问同一存储的文件系统适配器共用项目锁。同一目录的写入等待锁释放，嵌套目录间的写入冲突会提示在当前事务结束后重试。同一用户的 CLI 进程使用系统临时目录或 Windows 本地应用数据目录中的固定位置协调范围。适配器的 `rename` 必须拒绝覆盖非空目录。

自动回滚若有路径未恢复，错误会提供 `rollbackFailures` 和可重试回滚的 `transaction`。重试继续恢复待处理的路径。事务创建的目录在清空后清理，目录中另外加入的文件会保留。磁盘目录删除暂存原目录，恢复时保留原文件的元数据和链接关系，遇到同名冲突会保留备份供重试。覆盖项目内符号链接时写入并恢复其真实目标，覆盖硬链接时原地恢复文件内容。原子替换和移除单个硬链接文件会报告写入错误。

---

## 三、 CLI 源码交付与内部 Helper 处理

当用户通过 CLI 源码方式安装复合组件时（如 `Combobox`）：
1. **源码扫描与闭包计算**：`brutx-registry-vue` 在编译时递归扫描 AST，识别组件依赖的内部辅助函数（如 `useClearableSelection`）。
2. **随源码交付**：该内部 helper 的源码会被一并打包进对应组件的注册表 JSON 中，并落地到用户项目的组件子目录中。
3. **隔离的组件 index**：虽然源码文件被拷贝至本地，但组件的 `index.ts` 仅暴露契约规定的公共符号与类型，保证用户项目导入时依然遵循干净的接口契约。
4. **共享类型落位**。树型数据、通用选项等跨组件类型落位于 `src/types/` 或用户配置的 `sharedBase/types/`。Registry 收集 `import type`、`export type` 和 `import('…').Type` 等语法引用的共享文件。纯类型引用跨组件时，目标文件必须在当前条目及其传递安装依赖的交付文件中。若编译报告缺少目标文件，可将类型移至共享 `types/`，或改为引用安装时已有的类型模块。
5. **源文件解析**以导入文件所在目录为起点。清单和依赖闭包记录实际源文件，交付别名保留嵌套目录。例如 `./adapter.js` 可以解析到 `adapter.ts`，纯类型引用也可以通过 `.js`、`.mjs` 或 `.cjs` 找到对应的 TypeScript 声明文件。重写别名时保留这些后缀，源码安装后交由使用方的构建工具解析。注册表以 UTF-8 文本交付文件，遇到无法无损解码的资源时，编译会报告所属条目和文件路径。
6. **组件静态资源**随组件交付。注册表识别脚本静态导入的本地文本资源、Vue 默认资源属性中的静态路径（含 `img` 和 `source` 的 `srcset`）、CSS 与 PostCSS 样式块及已交付样式表中的静态 `url(...)`，以及相应 Vue 样式块的 `src`。资源路径从引用所在文件解析，支持相对路径、项目源码根路径和 `tsconfig` 中配置的本地别名。作者使用 Vite 别名时，应在 `tsconfig` 配置对应的源码路径。

   注册表用 `@/` 加交付路径记录样式中引用的本地文件。配套 CLI 根据引用文件和目标文件的实际安装位置生成相对路径，保留查询参数和片段。源码树 `assets/` 下的资源归入注册表的 `assets/`，CLI 将它们安装到项目源码目录或配置的 `sharedBase` 下。

   CSS `url(...)` 的裸路径优先查找样式表旁的文件，Vue 样式块的裸 `src` 按 npm 模块解析。对同目录样式表使用 `./` 明确指定相对路径。引用 npm 样式表或包内资源时，条目或其传递依赖须声明对应 npm 包。作者环境已安装该包时，编译检查请求的导出和实际文件。离线快照校验检查依赖声明，消费项目的构建工具解析包内路径。动态绑定、外部 URL、公开目录 URL、数据 URL 和本地片段继续由应用处理。

   编译和快照校验都按条目及其传递依赖交付的文件解析本地引用。运行时代码导入另一个组件时，条目须直接声明该组件，且目标文件在安装后可用。条目自带的 `assets/` 文件和跨组件目录资源须可从该条目的组件目录或共享目录沿脚本、模板或样式引用到达。纯类型导入和运行时导入分别解析，因此同一说明符可以指向声明文件和不同的实现文件。Registry 开发监听跟踪实际读取的文件和可能改变解析结果的路径，资源保存、替换、删除或补齐后会重新构建。

7. **语言包**由 `locale-zh-cn` 条目交付。`src/locales/` 下的语言模块按原目录结构安装，嵌套模块可通过相对路径互相引用。

编译和落盘校验都检查每个条目交付源码引用的外部运行时包。条目可通过自身的 `dependencies` 或传递安装的 `registryDependencies` 声明这些包，缺失时会报告包名及引用文件位置。带作用域的包和子路径按包名匹配，原有版本与类型包声明随条目交付。Vue 由使用方项目提供，`clsx`、`tailwind-merge` 和 `class-variance-authority` 由 CLI 初始化提供。运行时检查覆盖静态导入、带字面量参数的动态导入，以及 `import { type Foo }` 等在 `verbatimModuleSyntax` 下仍会加载模块的引用。

---

## 四、 升级流程与用户修改保护

源码安装、差异对比与升级遵循以下规则：

项目配置使用 `components.json` v1，必填字段见 [CLI 配置说明](../../apps/docs/guide/cli.md#配置文件-components-json)。配置无效时，`init --force` 停止并报告错误，`doctor` 报告待修正的字段。按项目实际路径和别名手动修正配置后再执行命令。`registry add`、`registry remove` 和 `doctor --fix` 在项目写锁内更新最新配置。诊断补丁所修改的字段若已被其他操作改动，命令会报告冲突并提示重新规划。磁盘配置的原子替换要求项目目录可写，并拒绝替换有多个硬链接的配置文件。Linux 使用支持保全元数据的 `cp`，也可通过 Python 3 完成复制。只查询或无需修改时可以读取只读目录中的配置。

CLI 在项目的 `.brutx/manifest.json` 中登记组件管理状态，包括项目相对文件路径、逐文件内容来源、注册表来源及版本，以及 npm 安装目标与待处理项。旧记录缺少可确认的逐文件来源时，恢复流程会保留该限制并提示手工处理。

1. **部分安装 (`brutx-vue add`)**：默认保留内容与注册表不同的已有文件。存在 `pendingFiles` 或 `pendingNpmDependencies` 时，`brutx-vue list` 的状态列会显示 `partial`，机器调用可使用 `list --json` 读取相应字段。
2. **差异对比 (`brutx-vue diff`)**：
   - `brutx-vue diff <component>` 按项目配置的安装路径比较上游与本地内容，覆盖组件目录和放在共享目录中的辅助文件。
   - 对有安装清单的组件，命令也比较其中登记的 npm 运行时依赖和注册表组件依赖。任一声明变化都会使组件显示为 `modified`，即使所有文件内容相同。JSON 的 `dependencyDeclarationsChanged` 表示声明是否变化，`integrityStatus` 继续表示已安装与所选注册表版本的文件交付状态。缺少安装清单或无法获取上游条目时，JSON 省略声明比较结果。
3. **冲突保护与合并 (`brutx-vue update`)**：
   - `brutx-vue update <component>` 可以继续合并部分安装的组件。组件已锁定版本时，默认按该版本继续合并，跨版本更新需要 `--across-versions`。锁定到自定义 HTTP(S) 注册表且缺少已登记的注册表基础地址时，用 `--registry` 明确提供该地址。
   - 添加和升级共用注册表依赖解析，安装所选组件需要的传递依赖。升级同步独立变动的依赖声明，也会补齐依赖组件缺失的交付文件。隐式依赖与已安装来源冲突时，需要通过 `--registry` 明确选择来源。依赖文件发生冲突时，命令会列出待处理路径并保留现有源码。
   - npm 依赖安装失败时，命令报告待安装的包并返回非零退出码。清单保留待完成项，重跑升级可继续安装，成功后清除记录。登记了工作区依赖目标时，清单必须同时记录安装时的工作区根。失败记录同时保存可识别的工作区根与目标包身份。只有工作区成员路径的待办需要明确选择原工作区和目标包重新登记。
   - 三方合并以每个文件上次应用的上游内容为基线，识别用户修改并结合上游变更进行合并。尚未应用新内容的文件保留原有基线及其来源。
   - 若同一文件的本地与上游修改冲突，CLI 默认写入冲突标记。本地删除保持原样，上游修改该文件或缺少对应基线时会记录为待解决冲突。用 `--ours` 确认删除后，相同上游内容不会再触发冲突。后来手动恢复成已确认的上游内容时，下次更新以该内容为基线。用 `--theirs` 可以接受当前上游文件。
   - 升级预览和执行共用文件计划。普通合并与强制覆盖均按整批组件更新后的归属和导入关系判断能否删除上游退役文件，并保留项目自有文件。
   - 缺失的合并基线按文件登记的来源及导入映射尝试恢复。独立规划和 `--dry-run` 可读取已有缓存，实际执行才写入待恢复基线、组件文件和清单。若规划后源码或安装版本发生变化，CLI 会在写入前提示重新合并。
4. **卸载 (`brutx-vue remove`)** 只处理清单中的文件归属。预览和执行均保留未登记文件及其他组件仍需的文件。卸载和升级在清理共享文件时检查项目脚本、Vue 模板和样式中的静态引用。只要保留的样式表仍通过 `url(...)` 使用某项资源，该资源就随样式表保留。手动安装的组件仍可通过 `list`、`info` 和 `diff` 查看，项目自行管理其文件。
5. **文件恢复 (`brutx-vue doctor --fix`)** 按项目相对路径查找 `installedFiles` 登记的来源。安装时接纳的内容与该文件的上游基线一致时用 `baseline` 恢复，有差异时用 `snapshot` 恢复。存在未决合并冲突、缺少来源记录或原始内容无法取得时，诊断会指出需手工处理的文件。

   `doctor --fix-only inject-css-tokens` 与初始化共用 CSS 规划器。入口缺失时，预览和执行按配置生成入口及相应的内联令牌或独立令牌文件导入。

   初始化和诊断通过同一规则定位项目工具文件。解析后的别名带 `.ts`、`.js`、`.mts`、`.mjs` 或 `.cjs` 后缀时使用指定文件，省略后缀时按上述顺序查找已有文件。没有现有文件时，使用 `jsconfig.json` 的 JavaScript 项目创建 `.js` 文件，其余项目创建 `.ts` 文件。`doctor --fix-only add-cn-function` 补齐已有工具文件缺失的 `cn` 与 `FOCUS_RING_CLASSES` 导出，保留现有实现、导入以及项目模块解析得到的转导出。生成的 JavaScript 工具函数遵循项目的 ESM 或 CommonJS 格式，并提供严格类型检查所需的 JSDoc。
6. **项目物料清单 (`brutx-vue doctor --sbom`)** 从安装清单导出 CycloneDX 1.5。CLI 按已登记的工作区与安装目标读取实际可用的直接 npm 依赖，默认安装使用项目目录。待安装目标留在安装清单中。消费端从 `metadata.tools.components` 读取 CLI 身份，并通过 `bom-ref` 关联顶层 `dependencies`。命令参数见 [供应链安全与合规](../../apps/docs/guide/security.md)。

---

## 五、 源码入口与核对检查点

### 1. 源码入口
- 契约定义：[`packages/ui/api-contract.ts`](../../packages/ui/api-contract.ts)
- 导出生成脚本：[`packages/ui/scripts/generate-exports.ts`](../../packages/ui/scripts/generate-exports.ts)
- 注册表编译核心：[`packages/registry/src/compiler/`](../../packages/registry/src/compiler)
- CLI 安装与升级逻辑：[`packages/cli/src/commands/add.ts`](../../packages/cli/src/commands) 与 `update.ts`
- 真实消费者集成测试：[`packages/cli/scripts/test-consumers.mjs`](../../packages/cli/scripts/test-consumers.mjs)

### 2. 修改检查点
- 工作区内，文档站客户端和浏览器测试通过 `brutx-shared-vue/design-tokens` 读取设计令牌，通过 `brutx-shared-vue/color-contrast` 计算颜色对比度。共享包总入口包含 Node.js 工具，供构建脚本与服务端使用。
- 修改组件公开导出时，运行 `pnpm check:generated` 验证契约一致性。
- 调整依赖或子路径时，运行 `pnpm test:consumers` 验证真实消费者打包与安装。
- 确保内部 helper 不泄漏至 `api-contract.ts` 的 public 列表。
