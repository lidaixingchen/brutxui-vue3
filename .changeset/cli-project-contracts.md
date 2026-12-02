---
"brutx-vue": minor
---

收紧 CLI 的项目配置、逐文件安装来源和卸载归属契约，并公开 `ProjectContext` 供编程调用。

#### 破坏性变更 · 项目配置

**影响范围**  缺少 v1 必填字段的项目，以及调用 `doctor --fix-only add-schema`、`add-config-version` 或 `set-style` 的脚本。

**变更原因**  命令使用项目明确提供的路径、别名和配置版本。

**迁移步骤**

升级前通过命令补写部分字段：

```bash
brutx-vue doctor --fix
```

升级后手动将 `components.json` 补齐为 v1，按实际项目保留已有选项和路径。Tailwind v4 无配置文件时使用空字符串。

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

`init --force` 和 `doctor --fix` 都会保留无效配置原文。修正后运行 `brutx-vue doctor --category config` 复查。

**自动迁移可行性**  可批量补齐三个固定字段。CSS 路径、Tailwind 配置路径及别名按项目核实。移除脚本中的上述三个 Fix ID。

#### 破坏性变更 · 安装清单与组件维护

**影响范围**  使用已有 `.brutx/manifest.json` 升级组件、恢复文件、重试工作区依赖，或卸载手动安装组件的项目。

**变更原因**  按原安装工作区和逐文件来源恢复内容，按登记归属清理文件。

**迁移步骤**

- `doctor --fix` 读取 `installedFiles` 中每个项目相对路径的 `baseline` 或 `snapshot` 来源。只有组件级内容摘要或文件名基线的项目，从版本控制或原安装副本恢复缺失文件，核对本地定制后再执行组件升级。普通 `update` 保留本地删除。上游修改或基线缺失导致冲突时，重新运行 `update <组件> --ours` 保留删除，或运行 `update <组件> --theirs` 接受上游内容。
- 有 `npmDependencyTargets` 的条目要补上原始 `npmDependencyWorkspace`。例如组件位于 `packages/ui` 且工作区根的包名为 `my-workspace` 时，在同一组件条目中加入 `"npmDependencyWorkspace": { "path": "../..", "packageName": "my-workspace" }`。未命名的根省略 `packageName`。若成员的 `path` 为 `.`，成员的包名须与根一致。仅有待安装状态的条目仍可读取。如果待办只记录了工作区成员路径，需明确选择原工作区和目标包重新登记后再重试。
- 自定义 HTTP(S) 注册表的锁定组件缺少 `registryBaseSource` 时，在跨版本命令中提供注册表基础地址。例如 `brutx-vue update button@1.2.0 --across-versions --registry https://raw.githubusercontent.com/my-org/ui-registry/main/registry` 会从同一仓库的 `v1.2.0/registry/button.json` 获取条目。按实际交付位置替换组织名、仓库名和产物目录。对其他版本执行 `info` 或 `diff` 时同样提供该地址。
- `brutx-vue remove button` 只删除清单登记且可移除的文件。手动安装的组件仍可使用 `brutx-vue list`、`info` 和 `diff` 查看，确认引用关系后由项目自行删除相应文件。编程调用可读取 `prepareRemoveComponents` 的 `unmanaged` 字段识别这些组件。

**自动迁移可行性**  工作区根、注册表和缺失文件的原始内容需人工核实。

#### 破坏性变更 · 编程写入

**影响范围**  调用 `writeComponentFiles` 或旧版 `injectNuxtConfig`，以及构造组件解析或变更计划的工具。

**变更原因**  写入上下文统一提供目录、配置、文件系统和路径解析。Nuxt 注入返回明确状态，计划按组件保留同一次解析的来源和版本。

**迁移步骤**

```ts
// 升级前
import { writeComponentFiles } from 'brutx-vue/api'

await writeComponentFiles(items, config, cwd, options)
```

升级后从 `brutx-vue` 或 `brutx-vue/api` 导入：

```ts
import { ProjectContext, writeComponentFiles } from 'brutx-vue/api'

const context = await ProjectContext.load(cwd, { configOverride: config })
await writeComponentFiles(context, items, options)
```

项目配置已落盘时可直接用 `ProjectContext.load(cwd)`。

将 `injectNuxtConfig(content, cssPath, componentsRelDir)` 改为 `injectNuxtConfig(content, { cssPath, componentsRelDir })`。结果为 `{ content, changed, status }`。状态为 `injected` 时写回返回的 `content`，`unchanged` 时保留原文，`manual-required` 时提示手动配置。

`ComponentMutationPlan` 的 `registrySources`、`registryBaseSources` 和 `versionByName` 迁移到按组件名索引的 `itemSnapshots`。每项包含 `item`、命中地址 `source`，以及有记录时的 `baseSource` 和 `version`。`ResolvedComponentPlan` 也要求提供该映射，仍保留 `hitSources`。

**自动迁移可行性**  可按调用点统一重写参数。需要文件系统适配器时在创建上下文时传入 `fs`。核对 Nuxt 手动配置分支和各组件快照记录的地址与版本。

#### 破坏性变更 · CycloneDX 1.5 物料清单

`brutx-vue doctor --sbom` 与 Registry 发布的 `registry-sbom.json` 均使用 CycloneDX 1.5 的顶层依赖图。读取方通过组件的 `bom-ref` 查找依赖，通过 `metadata.tools.components` 读取生成工具。项目导出记录在安装目标中实际找到的 npm 包及其版本。

```js
const ref = component['bom-ref']
const dependencies = bom.dependencies.find(edge => edge.ref === ref)?.dependsOn ?? []
```

消费 Registry 产物的工具应从标准 `properties` 读取清单与 SBOM 的绑定信息。构建未设置时间戳时，`metadata.timestamp` 省略。

```js
const properties = new Map(bom.properties.map(({ name, value }) => [name, value]))
const manifestIntegrity = properties.get('brutx:registry:manifestIntegrity')
const sbomIntegrity = properties.get('brutx:registry:sbomIntegrity')
```

升级 CLI 后，可在已登记的安装工程重新运行 `brutx-vue doctor --sbom`。使用 Registry 的项目应从目标发行版本下载配套 SBOM，再用 CycloneDX 1.5 工具校验。
