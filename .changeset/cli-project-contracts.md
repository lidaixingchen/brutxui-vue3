---
"brutx-vue": minor
---

CLI 使用 v1 项目配置和逐文件安装记录，更新编程入口与 CycloneDX 物料清单。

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
