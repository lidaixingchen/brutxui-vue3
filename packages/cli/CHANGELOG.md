# brutx-vue

## 0.12.0

### Minor Changes

- d7ac793: CLI 使用 v1 项目配置和逐文件安装记录，更新编程入口与 CycloneDX 物料清单。
  
  #### 破坏性变更 · CLI 项目配置 v1
  
  **影响范围**  使用旧版 `components.json` 或通过 `doctor` 补配置的项目。
  
  **变更原因**  CLI 按项目显式配置解析文件位置和别名。
  
  **迁移步骤**  0.11.4 的诊断命令可以补写缺失的 schema、版本或样式。
  
  ```bash
  brutx-vue doctor --category config --fix
  ```
  
  0.12.0 先补齐 `components.json`，按项目实际情况保留已有选项和路径。Tailwind v4 项目没有配置文件时，`tailwind.config` 写为 `""`。
  
  ```json
  {
    "$schema": "https://lidaixingchen.github.io/brutxui-vue3/schema.json",
    "$version": 1,
    "style": "brutalism",
    "tailwind": { "config": "", "css": "src/index.css" },
    "aliases": {
      "components": "@/components",
      "utils": "@/lib/utils",
      "composables": "@/composables"
    }
  }
  ```
  
  ```bash
  brutx-vue doctor --category config
  ```
  
  **自动迁移可行性**  可批量补齐 schema、版本和样式。按工程核对 CSS、Tailwind 配置路径和别名。移除脚本中的 `add-schema`、`add-config-version`、`set-style` 修复项。新版 `doctor --fix` 与 `init --force` 都保留无效配置原文。
  
  #### 破坏性变更 · 逐文件安装与恢复
  
  **影响范围**  使用 `.brutx/manifest.json` 管理旧安装、修复缺失文件或合并上游更新的项目。
  
  **变更原因**  组件级摘要描述整个组件，恢复和合并需要知道每个文件实际安装的内容。
  
  **迁移步骤**  0.11.4 的 `doctor` 可用注册表内容恢复旧清单中的缺失文件。
  
  ```bash
  brutx-vue doctor --fix
  ```
  
  0.12.0 按项目相对路径读取 `installedFiles`。`baseline` 使用登记的安装基线，`snapshot` 使用 `.brutx/installed/` 中的实际安装副本，`unavailable` 表示原始内容无法确证。旧清单缺少逐文件来源时，从版本控制的已知良好提交或原安装副本恢复需要找回的文件，再预览升级。下例的 `KNOWN_GOOD_COMMIT` 是保存正确内容的提交，`MISSING_FILE` 是确需恢复的项目相对路径。
  
  ```bash
  git restore --source="$KNOWN_GOOD_COMMIT" -- "$MISSING_FILE"
  brutx-vue update button --dry-run
  ```
  
  普通更新保留本地删除。上游改动或缺失基线导致冲突时，检查差异再执行 `brutx-vue update button --ours` 保留本地选择，或执行 `brutx-vue update button --theirs` 接受上游内容。
  
  **自动迁移可行性**  可列出缺少登记的路径，从能确认的原始副本自动恢复。仅凭旧组件摘要或基线文件名无法重建逐文件来源。
  
  #### 破坏性变更 · 工作区安装目标
  
  **影响范围**  读取旧清单或重试带工作区目标的依赖安装脚本。0.11.4 的组件清单没有工作区字段。若已使用带 `npmDependencyTargets` 的中间版本，读取这类条目时还需提供原工作区根。
  
  **变更原因**  工作区成员路径以根为基准。重试依赖安装时需要复用原安装时的工作区和成员。
  
  **迁移步骤**  0.11.4 可以从组件项目目录发起安装，CLI 根据工程配置选择依赖目标。
  
  ```bash
  brutx-vue add button --cwd packages/ui
  ```
  
  0.12.0 对已有工作区目标的条目补齐根记录。下例的清单位于 `packages/ui`，仓库根包名为 `my-workspace`，安装目标为 `apps/web`。将这两个字段并入现有组件条目。
  
  ```json
  {
    "npmDependencyWorkspace": { "path": "../..", "packageName": "my-workspace" },
    "npmDependencyTargets": [{ "path": "apps/web", "packageName": "web" }]
  }
  ```
  
  根包无名称时省略其 `packageName`。目标路径为 `.` 时，目标包名与根包名使用相同值。若待安装状态只有成员路径，确认工作区根和目标后按上面的字段重新登记，再从组件项目目录重试。
  
  ```bash
  brutx-vue update button --cwd packages/ui
  ```
  
  **自动迁移可行性**  可检查工作区根字段和待安装状态。原来的根、目标包与待办归属需依据安装记录核实。
  
  #### 破坏性变更 · 已锁定组件的跨版本来源
  
  **影响范围**  自定义 HTTP(S) 注册表中已锁定版本、清单内缺少 `registryBaseSource` 的组件。
  
  **变更原因**  CLI 用基础来源选择发行标签，用具体来源复用已锁定的快照。
  
  **迁移步骤**  0.11.4 的更新检查默认使用清单的 `registrySource`，脚本也可直接提供目标版本对应的完整地址。旧脚本示例中的 `REGISTRY_AT_TAG` 是已确认的目标版本注册表地址。
  
  ```bash
  brutx-vue update button --across-versions --registry "$REGISTRY_AT_TAG"
  ```
  
  0.12.0 对这种跨版本迁移显式提供可选择标签的基础地址和目标版本。下例的 `REGISTRY_BASE` 是实际提供标签快照的 GitHub Raw 产物目录，如 `https://raw.githubusercontent.com/my-org/ui-registry/main/registry`。
  
  ```bash
  brutx-vue update button@1.2.0 --across-versions --registry "$REGISTRY_BASE"
  brutx-vue info button@1.2.0 --registry "$REGISTRY_BASE"
  brutx-vue diff button@1.2.0 --registry "$REGISTRY_BASE"
  ```
  
  在该目录结构下，CLI 选择 `v1.2.0/registry/button.json`。更新成功登记后，后续命令可复用清单保存的基础来源。读取特定快照时仍可使用其固定标签地址。
  
  **自动迁移可行性**  可定位使用固定地址的脚本。选用哪个基础来源需核对原项目与 Registry 的发行记录。
  
  #### 破坏性变更 · 手动安装组件的卸载
  
  **影响范围**  使用 `remove` 清理从文件系统发现的手动安装组件的项目和脚本。
  
  **变更原因**  CLI 按清单归属和剩余引用确定可移除文件。
  
  **迁移步骤**  0.11.4 的 `remove` 可处理扫描发现的组件目录。
  
  ```bash
  brutx-vue remove button
  ```
  
  0.12.0 先预览删除计划。手动安装项仍可通过 `list`、`info` 或 `diff` 查看，核对项目引用后逐一处理文件。
  
  ```bash
  brutx-vue remove button --dry-run
  brutx-vue info button
  ```
  
  **自动迁移可行性**  编程调用可从 `prepareRemoveComponents(context, ['button'])` 的结果读取 `unmanaged`。项目自行决定相应文件的去留。
  
  #### 破坏性变更 · 使用 ProjectContext 编程写入
  
  **影响范围**  调用 `writeComponentFiles` 的工程工具。
  
  **变更原因**  写入从同一上下文取得工作目录、项目配置、文件系统和路径解析。
  
  **迁移步骤**  0.11.4 可直接传入组件和项目配置。
  
  ```ts
  import { writeComponentFiles } from 'brutx-vue/api'
  
  await writeComponentFiles(items, config, cwd, options)
  ```
  
  0.12.0 从 `brutx-vue` 或 `brutx-vue/api` 导入 `ProjectContext`。已落盘的项目配置可直接通过 `ProjectContext.load(cwd)` 加载。
  
  ```ts
  import { ProjectContext, writeComponentFiles } from 'brutx-vue/api'
  
  const context = await ProjectContext.load(cwd, { configOverride: config })
  await writeComponentFiles(context, items, options)
  ```
  
  **自动迁移可行性**  可按签名改写调用点。内存配置按 v1 补齐，自定义文件系统通过 `ProjectContext.load` 的 `fs` 选项接入。
  
  #### 破坏性变更 · Nuxt 配置注入
  
  **影响范围**  使用 `injectNuxtConfig` 三参数重载的调用方。
  
  **变更原因**  返回值显式区分写入、已配置与需要人工检查。
  
  **迁移步骤**  0.11.4 的三参数调用返回字符串或 `null`。
  
  ```ts
  import { injectNuxtConfig } from 'brutx-vue/api'
  
  const next = injectNuxtConfig(content, cssPath, componentsRelDir)
  if (next === null) console.warn('请检查 Nuxt 的 css 和 components 配置')
  else if (next !== content) await writeConfig(next)
  ```
  
  0.12.0 使用对象参数和结构化结果。`unchanged` 时保留原文。
  
  ```ts
  import { injectNuxtConfig } from 'brutx-vue/api'
  
  const result = injectNuxtConfig(content, { cssPath, componentsRelDir })
  if (result.status === 'manual-required') console.warn('请检查 Nuxt 的 css 和 components 配置')
  else if (result.changed) await writeConfig(result.content)
  ```
  
  **自动迁移可行性**  可自动合并参数并替换分支判断。动态 Nuxt 配置出现 `manual-required` 时人工核对样式入口与组件扫描目录。
  
  #### 破坏性变更 · 组件解析与写入计划的快照
  
  **影响范围**  读取或自建 `ComponentMutationPlan` 或 `ResolvedComponentPlan` 的调用方。
  
  **变更原因**  逐组件保留同一次解析得到的条目、命中来源、基础来源和版本。
  
  **迁移步骤**  0.11.4 分别读取解析命中地址及计划的来源与版本。
  
  ```ts
  const resolved = await client.resolve(['button'])
  const resolvedSource = resolved.hitSources.get('button')
  const source = plan.registrySources.button
  const version = plan.versionByName.get('button')
  ```
  
  0.12.0 将解析结果的 `itemSnapshots` 直接交给自建的变更计划。快照以组件名为键，每项包含 `item` 和 `source`，有记录时还包含 `baseSource` 和 `version`。`ResolvedComponentPlan` 仍提供 `hitSources`。
  
  ```ts
  import type { ComponentMutationPlan } from 'brutx-vue/api'
  
  const resolved = await client.resolve(['button'])
  const plan: ComponentMutationPlan = { ...planFields, itemSnapshots: resolved.itemSnapshots }
  const snapshot = plan.itemSnapshots.get('button')
  const source = snapshot?.source
  const version = snapshot?.version
  ```
  
  其中 `client` 为 `RegistryClient`，`planFields` 为原有文件操作等其余计划字段。自建解析器从同一次解析填充该映射，覆盖计划内的组件及其注册表依赖。
  
  **自动迁移可行性**  标准解析器的返回值可直接传递。自定义解析器需核对来源与版本记录的语义。
  
  #### 破坏性变更 · CLI 项目 CycloneDX 物料清单
  
  **影响范围**  读取 `brutx-vue doctor --sbom` 生成的 `brutx-sbom.json`，或使用编程入口 `generateProjectSbom` 的调用方。
  
  **变更原因**  CycloneDX 1.5 的标准依赖图通过物料引用关联项目、BrutxUI 组件与实际安装的直接 npm 依赖。
  
  **迁移步骤**  以下片段中的 `bom` 为对应版本项目 SBOM 的 JSON 内容。0.11.4 从物料对象和工具数组读取数据。
  
  ```js
  const button = bom.components.find(entry => entry.name === 'button' && entry.type === 'application')
  const refs = button?.dependencies ?? []
  const tools = bom.metadata.tools
  ```
  
  0.12.0 重新执行 `brutx-vue doctor --sbom`，从顶层 `dependencies` 获取边，再按 `bom-ref` 关联 `components`。项目根物料位于 `metadata.component`。
  
  ```js
  const button = bom.components.find(entry => entry['bom-ref'] === 'brutx:button')
  const refs = bom.dependencies.find(edge => edge.ref === button?.['bom-ref'])?.dependsOn ?? []
  const byRef = new Map(bom.components.map(entry => [entry['bom-ref'], entry]))
  const npmPackages = refs.map(ref => byRef.get(ref)).filter(entry => entry?.type === 'library')
  const tools = bom.metadata.tools.components
  const generatedAt = bom.metadata.timestamp
  ```
  
  npm 物料使用安装目标中实际找到的包名和版本，作用域存于 `group`，待安装目标跳过。无法确证的版本字段省略。项目导出在 `metadata.timestamp` 写入导出时间，Registry 的来源绑定属性属于发布物料清单。
  
  **自动迁移可行性**  CI 可重新导出、替换读取脚本并用 CycloneDX 1.5 校验。实际版本与目标覆盖范围以导出时的项目安装状态为准。
  
  #### 破坏性变更 · Registry 发布 CycloneDX 物料清单
  
  **影响范围**  读取 `registry-sbom.json` 或根据其内容关联 Registry 发布清单的工具。
  
  **变更原因**  标准依赖图表达 Registry 条目和声明的 npm 依赖，标准 `properties` 保存对应发行版的清单绑定。
  
  **迁移步骤**  以下片段中的 `bom` 为与对应发行版配套的 Registry SBOM。0.11.4 从物料对象取依赖，从顶层自定义字段取摘要。
  
  ```js
  const button = bom.components.find(entry => entry['bom-ref'] === 'brutx:button')
  const refs = button?.dependencies ?? []
  const tools = bom.metadata.tools
  const { manifestIntegrity, integrity: sbomIntegrity } = bom
  const builtAt = bom.metadata.timestamp
  ```
  
  0.12.0 从同一发行版取得 `registry-sbom.json` 和 `registry-manifest.json`。通过物料实际的 `bom-ref` 读取依赖，并从属性数组读取两个摘要。
  
  ```js
  const button = bom.components.find(entry => entry['bom-ref'] === 'brutx:item:button')
  const refs = bom.dependencies.find(edge => edge.ref === button?.['bom-ref'])?.dependsOn ?? []
  const byRef = new Map(bom.components.map(entry => [entry['bom-ref'], entry]))
  const npmSpecifiers = refs.map(ref => byRef.get(ref)).filter(entry => entry?.type === 'library')
    .map(entry => entry.properties?.find(prop => prop.name === 'brutx:registry:npmSpecifier')?.value ?? entry.name)
  const tools = bom.metadata.tools.components
  const properties = new Map(bom.properties.map(({ name, value }) => [name, value]))
  const manifestIntegrity = properties.get('brutx:registry:manifestIntegrity')
  const sbomIntegrity = properties.get('brutx:registry:sbomIntegrity')
  const builtAt = bom.metadata.timestamp
  ```
  
  Registry 根物料见 `metadata.component`，其引用格式为 `brutx:registry:<名称>`。npm 物料描述注册表声明的规格，安装版本由消费项目解析。旧版未提供构建时间时写入 `null`。新版构建设置 RFC 3339 格式的 `BRUTX_REGISTRY_BUILD_TIMESTAMP` 时写入该值，未设置时省略字段。
  
  **自动迁移可行性**  可更新字段读取和 CycloneDX 1.5 校验步骤，并按发行版本取配套资产。保留发布产物提供的摘要和可选构建时间。

### Patch Changes

- d9cd6f8: CLI 按需加载命令实现，缩短帮助、版本和列出组件等入口的启动时间。
- 3f38e7e: Vite 项目初始化会优先选择应用实际加载的全局样式，使令牌写入正确的 CSS 入口。
- abaa855: `doctor` 的 JSON、SARIF 和 JUnit 报告作为单个文档写入标准输出。修复计划、文件差异和执行摘要写入标准错误，便于在自动化流程中直接解析报告。
- 57b0599: `doctor` 可以预览并恢复缺失的 Tailwind CSS 入口及令牌。初始化与诊断共用工具文件定位规则，诊断修复保留已有的工具实现、导入和转导出，并补齐缺失的 `cn` 或 `FOCUS_RING_CLASSES` 导出。
  
  JavaScript 工具文件使用项目的 ESM 或 CommonJS 格式，生成的 `cn` 支持严格的 `checkJs`。
- 4e5ad54: 让 pnpm 初始化、添加和更新的依赖安装使用已选工作区根和成员目录。预览和失败提示提供可复制的命令，支持路径包含空格的工作区。组件清单记录工作区根的相对位置，便于从嵌套项目更新组件或在工作区整体迁移后重试。
- b131046: 批量安装会在写入前核对多个组件的目标文件。同一份源码只写入一次并登记所有归属，内容冲突会在预演和实际安装时报告。CLI 根据实际接纳的组件和待办安装依赖，中断后保留各工作区成员的完成状态，重试时只处理剩余目标。
- 2cb8592: 组件对比、诊断和卸载使用安装清单判断文件归属，保留项目手写文件和其他组件正在合并的文件。修复缺件和内容漂移时，CLI 会恢复上次实际安装的内容，包括升级时已接纳的本地定制。离线依赖检查支持带版本的组件名称。
- 55794e1: 注册表增删、缓存清理和项目创建支持全局演练。注册表命令显示拟变更的来源和配置路径，缓存命令显示缓存目录及年龄筛选命中的条目数，项目创建命令显示脚手架模板、安装命令和初始化目标。
- d0d4148: 修复源码安装的按钮在键盘聚焦时缺失焦点环、按下时保留硬阴影的问题。
- 3fd35d4: 在 TypeScript 项目引用布局中，初始化和添加组件可以沿用应用配置里的路径别名。
- 93334af: 源码安装支持共享工具导入保留 JavaScript 模块后缀，并正确映射到工作区或自定义工具路径。
- b7cd906: 创建项目和初始化时沿用选定的包管理器，支持 Bun 的两种锁文件，并尊重子项目的 npm 锁文件。注册表列表与诊断支持私有来源的认证和同源重定向。
- 20ef5c3: 源码安装 Avatar 时会补齐图标依赖。注册表在发布时根据组件及其依赖所交付的源码核对运行时包，帮助安装项目获得所需依赖。
- 01df4d9: 修复局部主题和组件级覆盖中的边框宽度与圆角解析，并使 CLI 静态阴影工具类在当前元素上读取运行时令牌。
- 67d4203: 修复局部暗色与主题预设中的颜色工具类解析，使背景、前景和微妙背景随当前作用域的运行时令牌变化。同步 UI 与 CLI 的令牌生成管线，并补齐生成幂等及浏览器回归测试。
- aacc07f: 支持 Vue 子树和独立应用在指定容器中切换主题预设、亮暗模式与自定义变量，打开的弹层同步继承触发器主题。修复主题初始化忽略默认颜色模式及两种局部语言提供方式回退结果不一致的问题。
- d271518: 安装组件时交付 Vue `<script setup>` 泛型及 JavaScript、JSX 的 JSDoc 类型查询引用的本地类型模块，并按项目的安装路径重写这些引用。
- ff4cf32: 组件安装会交付 Vue 内联样式及外部 CSS 和 PostCSS 样式表中静态引用的本地资源。CLI 根据组件、样式表和资源的实际安装目录重写相对路径，并保留查询参数和片段。

## 0.11.4

### Patch Changes

- 75ad115: 修复组件事务回滚、提交清理与依赖安装的错误报告，统一响应体接收阶段的超时和取消处理；修复并发依赖循环与请求策略隔离，并复用更新检查阶段的注册表快照。
- 4c36e41: 修复剪贴板调用、表单字段绑定、上传状态同步、日期筛选与快捷项边界、树节点级联选择、通知计时、价格周期标签及轮播和毛刺动画计时。
  
  组件更新使用完整路径保存基线并保留完整文件清单，支持旧基线恢复和单文件布局差异检查。注册表依赖闭包复用真实模块解析路径，支持 JavaScript 扩展名引用 TypeScript 源文件。
- b385b08: 修复工作区安装的配置继承、语言包与指令别名解析、注册表组件依赖分发、缓存版本刷新、并发请求取消统计和并发删除回滚时序；同步 TreeView 父级节点的原地变更及异步加载结果，并补充回归与产物安装验证。
- b04d586: 统一集合选项的高亮、选择标记、禁用与键盘焦点反馈，保持行位置和字重稳定；同步源码安装的共享依赖与注册表分发。
  
  新增集合选项高亮背景和前景令牌。完整自定义主题需补齐 `itemHighlight` 与 `itemHighlightForeground`，自定义选项样式按 `data-highlighted` 和 `data-focus-visible` 适配。
  
  优化颜色选择器的响应式双栏布局，使清除按钮与输入框同步悬浮和按压；统一组合框触发器的悬浮反馈。
  
  完善跨包浏览器测试的源码类型检查，并补齐嵌套树选择项的指针高亮恢复验证。

## 0.11.3

### Patch Changes

- 553091e: 源码安装按公开契约交付组件 index，并完整安装内部 helper、共享类型与运行时依赖。共享类型路径支持项目别名与 sharedBase，保持 diff/update 的本地修改保护。

  diff 命令正确传递组件列表、Registry 来源和 JSON 输出选项，用于跨快照比较与更新。

## 0.11.2

### Patch Changes

- fix(deps): 升级依赖并配置 overrides 修复安全中心警报

## 0.11.1

### Patch Changes

- 重塑滑块与滚动条工控视觉，优化交互细节与类型导出，增强 CLI 稳定性

## 0.11.0

### Minor Changes

- UI 包与 CLI 包 v0.11.0 中版本发布：

  - **VFS 虚拟文件系统与深模块重构**：引入抽象文件系统与内存/物理适配器，CLI 与脚本全量消除裸 I/O 穿透；引入 ScaffoldEngine 原子事务与 AST 精准切片注入；封装 AuditLogStorage 深模块。
  - **设计令牌单一信源与多端生成**：下沉设计令牌至 `design-tokens.ts` 单一信源，自动生成 CSS 变量与多端样式；支持 Subtle 浅色衍生令牌与机械弹性动效；阴影与按压反馈改用盖影语义。
  - **全库组件无障碍 (a11y) 与交互加固**：全面强化焦点管理与键盘可访问性，修复 Form、DatePicker、Kanban、NumberInput、DashboardShell、Dialog、Message 等组件的状态残留、SSR 水合与事件边界。
  - **质量门禁与零 I/O 测试**：构建与扫描脚本收敛至单一事实源，建立全工程零 I/O 测试套件与双向一致性核对门禁。

## 0.10.1

### Patch Changes

- 修复审查发现的缺陷：主题组合式函数与编辑器内部状态收敛、carousel 交互调整、回退样式与令牌脚本加固，以及 CLI 令牌校验脚本修复

## 0.10.0

### Minor Changes

- 发布 UI 与 CLI 的 0.10.0 中版本更新。

  - **brutx-ui-vue**：补齐 composables 聚合入口的类型导出；DataTable 列过滤改为增量 patch 合并，避免并发更新互相覆盖；composables 内部状态全库只读化重构（对外行为经 setter 收敛）；按代码审查逐轮修复 useDialogEnhanced、useThrottle、useTheme、useUpload、useToast、useDataTable\*、useKanban、useCarousel\*、useClipboard、useColorHistory、useAudioEngine、useCanvasInteraction、useReducedMotion、useAnimation、useMessage、useMessageBox 等交互与生命周期缺陷。

  - **brutx-vue**：registry 完整性哈希算法升级为覆盖 path/type/content 的顺序无关哈希并自校验，可发现字段互换篡改（旧哈希不再匹配，registry 产物已重建）；registry 产物改为发布时构建，入库机制拆除；按代码审查修复 manifest 签名验证与缓存安全加固、CSS 注入 markers 统一判据、组件移除依赖图校验、diff 类型改官方类型等稳定性问题。

## 0.9.4

### Patch Changes

- 06e3c6c: fix(ui): 焦点环改用主题令牌并补充透明 outline 降级；统一 createDarkModeToggle 与 createThemeVariables 的暗色模式状态（引用计数共享 store + 跨标签页同步）；tree 节点选中边框改由变体显式控制，消除级联顺序依赖

## 0.9.3

### Patch Changes

- 修复 AI 代码审查（.ocr-reports/ui-core.md）发现的 43 个问题，并沉淀 CLI 稳定性修复：

  - **brutx-ui-vue**：类型声明改用官方 embla 类型并移除 .vue 通配 shim（由 vue-tsc 接管）；v-loading 定位还原去除死代码并补 Spinner 兜底；清理 API 收敛为 `destroyBrutxUI` 统一入口；Transfer/Tour 公共类型抽取到独立 types 模块；语言包类型收窄（months 只读、占位符标注）与 mergeLocale 深合并语义；测试基础设施健壮性（定时器恢复、ResizeObserver mock、axe 检测）；工具类型支持函数式组件与内置类型守卫；主题对比度达标 WCAG AA 与 createCustomTheme 运行时校验；版权年份动态化与非文案默认值移出语言包
  - **brutx-vue**：本地 registry 组件列表过滤元数据文件、命令白名单与错误码单一数据源、cn 模板自包含、缓存原子写入与损坏防御、审计与 update 命令错误隔离等修复

## 0.9.2

### Patch Changes

- 修复全局与子命令同名 --dry-run option 导致命令级 dry-run 失效的问题；vscode-snippets 解析失败时保留异常 cause 链便于诊断

## 0.9.1

### Patch Changes

- fix(ui): 补齐组件依赖元数据，修复 variants 样式、组件逻辑与 composables 边界问题（含代码审查回归与测试补充）

## 0.9.0

### Minor Changes

- 7e5efd6: CLI 基础设施全链路闭环（INFRASTRUCTURE_CLOSURE_PLAN）：

  - **Ed25519 签名信任链闭环**：内置官方 Root 公钥（`OFFICIAL_PUBLIC_KEYS`），零配置即可验签官方 Registry；`components.json` 支持 `requireSignature` / `trustedPublicKeys` 项目级配置；`--require-signature` flag 现真正激活严格模式。
  - **manifest 内容完整性校验**：验签前先复算 manifest 自身 integrity 并与 `integrity` 字段比对（与 build 侧共用 `computeRegistryManifestIntegrity` 单一实现源），封堵"篡改内容但保留原签名"的空子；签名/完整性失败不再折叠成泛化 `REGISTRY_FETCH_FAILED`。
  - **默认多源 + 离线韧性**：默认 Registry 源改为 GitHub Raw + jsDelivr CDN 双源（`DEFAULT_REGISTRY_SOURCES`），零配置即可 CDN fallback；离线模式依次尝试各源缓存并输出 `[OFFLINE CACHE HIT]` 提示。
  - **源管理子命令**：新增 `brutx registry list / add / remove` 命令式管理 `components.json` 的 `registries`。
  - **缓存可观测性**：`brutx doctor` 报告缓存条目数、占用体积与离线可用状态。
  - **构建侧自动签发**：`build-registry.ts` 检测 `BRUTX_REGISTRY_PRIVATE_KEY` / `BRUTX_REGISTRY_KEY_ID` 时对 registry-manifest 自动签名（CI 注入），Fork/本地保持未签名向后兼容。

## 0.8.1

### Patch Changes

- 修复 changelog 归档机制多项 bug，修复 CI typecheck 失败问题，更新依赖以解决安全漏洞，重构 CI/CD 流水线与构建缓存配置，完善组件与项目文档。

## 0.8.0

### Minor Changes

- ## brutx-ui-vue (0.9.4 → 0.9.5)

  ### ⚠️ Breaking Changes

  > 注：本次按 patch 发布，但包含 2 项面向用户的公共 API 变更。用户升级时需关注导入路径调整。

  - **ui/exports:** `brutx-ui-vue/calendar` 不再导出 `DatePicker`/`useDatePicker`，`brutx-ui-vue/carousel` 不再导出 `useCarousel`。请改用 `brutx-ui-vue/date-picker`、`brutx-ui-vue/useDatePicker`、`brutx-ui-vue/useCarousel` 子路径。
  - **ui/re-export:** 移除主入口 `index.ts` 中全部 reka-ui 值 re-export（Dialog/DialogTrigger/DialogPortal/DialogClose、AlertDialog 系列、Sheet 系列、Popover/PopoverTrigger/PopoverAnchor、Tooltip/TooltipTrigger、SelectGroup/SelectValue、DropdownMenu 系列、TabsRoot）。`import { Dialog, Popover, Tooltip, ... } from 'brutx-ui-vue'` 的代码需改为直接从 `reka-ui` 导入（reka-ui 仍作为 peerDependencies 保留）。

  ### 🐛 Bug Fixes

  - **ui/toast:** 修复 useToast 与 Toast.vue 双定时器冲突
  - **ui:** 修复 FormWizard/Dialog/TreeView 三处状态与 i18n 问题
  - **ui/dialog:** handleClose 并发守卫与 initSize rAF 取消
  - **ui/cascader:** 预选值未找到时不再错误高亮首页
  - **ui/data-table:** 重置 warnedColumns 并提取魔法数字为默认常量
  - **ui/lib:** date.ts 安全 WW token 解析与 render-imperative timer 跟踪
  - **ui/theme:** useTheme fallback 引用计数清理

  ## brutx-vue (0.7.4 → 0.8.0)

  ### ✨ Features

  - **cli/manifest:** Ed25519 签名校验基础设施 + 公钥轮换 + REGISTRY_SIGNATURE_INVALID
  - **cli/registry:** 多 registry 源与离线韧性（离线模式 + auth + reachability）
  - **cli/cache:** 缓存层升级（条件请求 + 并发去重 + LRU 上限 + registry 版本绑定）
  - **cli/doctor:** 消费 manifest 实现 integrity 漂移与孤儿检测
  - **cli/doctor:** 新增 `--sbom` 与签名默认 warn 严格模式
  - **cli/update:** 版本约束体系（version-pinned 默认锁定 + `--across-versions` 解锁）
  - **cli/deps:** 组件版本治理体系化（resolveDeps 去重 + 去硬编码 URL + manifest 版本契约）
  - **cli/audit:** CLI 操作审计日志与全局 dry-run（`BRUTX_DRY_RUN=1` 或 `--dry-run`）

  ### 🐛 Bug Fixes

  - **cli:** 修复打包后 doctor 命令找不到 package.json 的问题
  - **cli:** fetchWithSources 离线全失败时保留首个 CliError 作为 cause
