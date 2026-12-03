# 发布架构与原理

> 本文档解释发布**系统**的工作原理与一次性配置；**每次发布的操作手册见 [RELEASE.md](./RELEASE.md)**。
> 结构性问题（谁调用谁、改动破坏面）优先用 CodeGraph 查询。

## 版本发布链路

`publish.yml` 由 push `v*` tag 触发，云端完成发布。整体流程由**发布门禁检验**与**状态机发布协调器**两阶段构成：

### 1. 发布门禁检验

云端发布先确认 tag 提交可从 `main` 到达，并绑定 `main` push 事件中同一提交的成功 CI。CI 承担类型、样式、测试、浏览器、包契约与真实消费者检查。发布协调器还会在首次写入 GitHub 或 npm 之前，使用冻结的消费者锁文件对本次待分发的两个 tarball 运行 U1、C1、C3。

发布端依次执行只读生成检查，构建 UI、CLI 和 Registry 候选，检查未消费的 Changeset，并从根 CHANGELOG 提取发行说明。Registry 构建保持独立执行，签名凭证在候选构建步骤成对注入。文档站构建由 CI 的站点作业执行，部署工作流下载并发布该产物。

本地 `pnpm release:check` 用于发布准备时的工作区验收；它与云端同提交 CI 绑定各自对应开发工作区和待分发提交。

### 2. 状态机发布协调器（`scripts/release/release-coordinator.mjs`）

门禁通过后，云端统一启动状态机协调器执行密封打包与分阶段分发，严格遵循六大状态流转：

1. **`PREPARED`**：先清理并重建 staging 目录，再通过与 CI 消费者任务共用的归档入口打包 `build:artifact` 的输出。归档阶段禁用打包钩子。协调器收集 Registry 产物，生成 `release-manifest.json` 与 `SHA256SUMS`，将候选复制到发布协调器专用的临时目录，再核对已发布的精确版本和公开资产。候选 Registry 复用构建时的快照校验，核对条目、索引、清单与 CycloneDX 1.5 SBOM 的来源绑定。U1、C1 和 C3 从这批候选派生的独立副本安装 tarball。场景证据和矩阵生成的 `consumer-results.json` 保存在 staging 的 `consumers/` 下，也可用 `BRUTX_CONSUMER_EVIDENCE_DIR` 指定保存目录。C1 和 C3 通过回环 HTTP 读取发布协调器保留的 Registry 文件，使用候选 CLI 的严格模式与内置公钥验签。C1 核对 Registry 版本、tag、提交和签名清单中的所有条目。任一验收失败即终止发布。
2. **`DRAFT_ASSETS_READY`**：协调器清理当前候选未包含的草稿资产，并将通过验收的 Registry、tarball 和发布清单整组上传。恢复已公开的 Release 时，协调器在准备阶段批量下载资产，比对发布清单中的版本、提交和资产声明，并逐件比对其余资产内容。缺少两项签名凭证时，仅当已公开的 Registry 清单移除签名与密钥 ID 后与本次构建清单一致，才可采用已公开的签名清单继续核对和严格验收。公开资产与消费者验收均通过后，协调器将已验收的签名 Registry 清单、原发布清单与 `SHA256SUMS` 保存至 staging。发布清单保留原发布环境。
3. **`NPM_PACKAGES_READY`**：使用 `brutx-staging` 标签上传密封 tarball，并确认 npm 可查询到两个包的精确版本。恢复时核对已上传版本的 shasum 和 integrity。上传报错后，精确版本及包身份核验通过才继续。
4. **`RELEASE_PUBLISHED`**：两个精确版本可查询后，以 `make_latest: "false"` 公开 GitHub Release 的版本化资产，同时同步当前候选的发行说明。仓库首发时，GitHub 可能自动选取这份正式 Release 作为 `latest`。
5. **`CHANNELS_ADVANCED`**：依次推进并核验两个 npm 包的渠道。正式版本使用 `latest`，随后更新 GitHub Release 的 `make_latest: "true"`。预发布版本使用去掉末尾序号后的完整渠道名，例如 `beta.2` 和 `beta-next.1` 分别推进 `beta` 和 `beta-next`。若预发布渠道名等于 `latest`、`brutx-staging`，或可解析为语义化版本范围，则使用 `next`。发布清单记录实际采用的 npm 渠道，GitHub Release 保留预发布标记。协调器每次写入前按语义化版本比较目标与当前渠道，保留等于或高于目标的版本。
6. **`COMPLETED`**：输出已完成阶段、新发布包和恢复时核验的包。
GitHub Release、npm 包与渠道更新分别提交。重跑时协调器读取各渠道的实际状态，继续尚未完成的更新。公开渠道查询均成功后才开始写入，并在每次推进前重新读取对应渠道。所有写入者共同使用 `publish-global` 并发组时，渠道的读取与写入由发布工作流串行协调。

`candidate-manifest.json` 使用 `tarballFile` 记录与清单同目录的包文件名。候选目录可以整体搬迁，两个包都必须在清单所在目录下可用，缺失任一个即终止消费者验收。

使用 `node scripts/release/release-coordinator.mjs --dry-run` 可预览版本和渠道。预览仅读取本地包版本并输出计划。
本地通过 `pnpm release`（`pnpm release:check` 的同名别名）执行发布门禁核验；云端 CI 则在 Tag 触发后统一调用 `node scripts/release/release-coordinator.mjs` 执行六阶段发布。针对状态机逻辑的自动化演练与流程测试由 `pnpm test:release` 独立保障。

主分支 push 运行发布测试。PR 按合并基点后的变更选取发布测试，范围包括发布脚本、候选归档与 Registry 服务、CLI 严格验签夹具，以及 Registry 构建、签名和校验入口。现有工具检查作业运行发布测试，由 Registry 构建入口签发测试产物，使用发布协调器验证 SBOM，再由 CLI 严格验签。

## Changelog 自动生成（changeset）

### 工作原理

1. **声明变更**：PR 时通过 `pnpm changeset` 交互式生成 `.changeset/*.md` 文件，描述变更类型（major/minor/patch）和变更内容
2. **版本提升**：合并 PR 后运行 `pnpm release:prepare`，依据当前工作区的全部声明、依赖和预发布状态计算 Changesets 版本计划，确认 UI 版本会提升，且对应的发行 tag 尚未存在。在当前提交的隔离副本调用 `changeset version` 得到各包版本、CHANGELOG、声明消费及提交信息。将确切的版本与根日志计划保存在 Git 公共目录，再使用独立索引提交 `chore(release): 更新工作区版本`，正文列出本次变更包与目标版本。
3. **门禁与发布**：本地运行 `pnpm release:check` 验证全部契约，再创建本次发行 tag。推送 main 并确认 tag 指向的提交已通过 main push CI 后，使用 `git push --no-follow-tags origin refs/tags/v<version>:refs/tags/v<version>` 触发云端发布。

当 PR 修改 UI 或 CLI 的 `src/` 或 `package.json` 时，CI 比较合并基点与 PR 分支提交以识别新增声明，再以目标提交为基线，用 Changesets 在 GitHub 的合并结果上计算版本计划。至少一份新增声明须为可参与版本提升的工作区包指定 `major`、`minor` 或 `patch`。符合豁免条件时，可在 PR 标题使用 `[no-changeset]`。

发布准备读取 `.changeset/pre.json` 的 `mode` 和 `tag`，以及 `.changeset/pre/` 内已进入预发布的声明。活跃的预发布渠道使用单段 SemVer 标识，Changesets 将序号追加在渠道后的第一个点号之后，并在下轮从该位置递增。预发布期间只消费待发布声明，退出预发布时将这些已处理声明纳入正式版本计划。

`release:prepare` 的 CHANGELOG 提交只包含根 `CHANGELOG.md`、本次新生成的版本归档文件、随归档更新的索引页，以及文档站版本历史页。版本与根日志均按计划逐文件原子替换。提交钩子在原工作树运行，读取本次提交的独立索引。脚本核对提交的父级和内容，锁定目标引用后检查当前分支和父提交，再提交引用事务。随后 Git 以独立的索引事务合并提交前后的树，冲突时保留原暂存内容以及已写入的工作树文件。发布计划留在 Git 公共目录，重跑时识别已完成的提交并继续同步索引。

### Changeset Commit 与 CI 发布触发契约

> [!NOTE]
> **Changeset Commit 配置契约**
> 工程在 [.changeset/config.json](../../.changeset/config.json) 中配置了 `"commit": "../scripts/release/changeset-commit.mjs"`，路径相对配置文件解析。[提交信息生成器](../../scripts/release/changeset-commit.mjs)为变更声明使用 `docs(changeset): 记录版本变更`，为版本提升使用 `chore(release): 更新工作区版本`。完整摘要与包版本清单放在正文，标题长度与发布包数量解耦；生成器不追加 `[skip ci]`，提交继续触发正常 CI。

`pnpm test:release` 包含生成消息的 commitlint 验证，并在隔离 Git 工作区运行实际 Changesets 版本提升与提交钩子，验证配置加载、版本更新和自动提交链路。发布后仍需核对 Publish run 与 npm 产物状态。

### Commit 格式要求

```text
<type>(<scope>): <subject>

type: feat | fix | docs | style | refactor | perf | test | build | ci | chore | revert
scope: ui | cli | docs | registry | shared | deps | theme（可选，支持并推荐使用如 `ui/toast` 的子 Scope）
```

Breaking Change 标记方式：

- `feat(ui)!: 重命名 Button API`（加 `!`）
- commit body 中写 `BREAKING CHANGE: description`

根 CHANGELOG 生成依赖 commit message 质量，请严格遵守 [提交信息规范](./COMMIT_CONVENTION.md)。

## 根 CHANGELOG.md 生成

根仓库的 [CHANGELOG.md](../../CHANGELOG.md) 由 [scripts/release/generate-changelog.mjs](../../scripts/release/generate-changelog.mjs) 维护，与 Changesets 各包独立 CHANGELOG 互补。脚本汇总发布范围内的 Conventional Commits，按类型分组生成条目，并附上显式标记的破坏性变更简述和迁移正文。

### 脚本工作原理

1. **确定发行范围**。默认使用 `packages/ui/package.json` 的版本。终点为对应的 `v<version>` tag，尚未打 tag 时使用 `HEAD`。从该提交的历史中查找起点。正式版取上一份正式版，预发布可取上一份预发布或正式版。用 `--from` 可以显式指定起点。
2. **收集 commits**：`git log <from>..<to>` 按 `%H%x1f%s%x1f%b%x1f%an%x1f%ae` 分隔提取
3. **解析与过滤**：按 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/v1.0.0/) 正则拆解 type/scope/subject；`release`/`RELEASING` 类型一律剔除；`chore` 类型仅在标记为 breaking 时保留
4. **分类与渲染**：按 [scripts/release/changelog-sections.mjs](../../scripts/release/changelog-sections.mjs) 的 `SECTION_ORDER` 固定顺序渲染（破坏性变更 → 新功能 → 重构 → 修复 → 文档 → 测试 → 其余兜底）。条目包含作用域、标题及提交链接，破坏性变更的迁移正文随条目缩进，并保留 Markdown 结构。
5. **写入版本段**。生成新版本时，更新 `Unreleased` 标题中的比较链接，保留该段手写内容，再插入版本段。目标版本段已存在时，显式指定 `--date`、`--from` 或 `--scope` 会重新生成该段，其他版本段原样保留。

### 注意事项

- 该脚本仅维护根 `CHANGELOG.md`；各包 CHANGELOG 仍由 changeset 在 `pnpm version-packages` 时生成
- `pnpm changelog:dry` 可干跑预览（不写文件）；`--from` / `--version` / `--date` / `--scope` 可显式指定参数

## GitHub 发行版描述（Release Notes）同步

发布时通过 [scripts/release/extract-release-notes.mjs](../../scripts/release/extract-release-notes.mjs) 从 `CHANGELOG.md` 或对应归档中按 `## [版本](对比链接)` 标题提取变更日志，并在独立 Markdown 文件末尾追加 `**Full Changelog**: https://github.com/.../compare/...`。CI（`publish.yml`）将说明交给发布协调器。协调器在新建草稿时写入说明，并在公开新建或已有的草稿时，通过同一次 `gh release edit` 提交当前候选说明和公开状态。已公开的 Release 重跑时沿用已公开的说明。

## CHANGELOG 归档机制

为避免根 [CHANGELOG.md](../../CHANGELOG.md) 随版本累积无限增长，自 v0.9.5 起引入归档机制：根文件仅保留**最近 3 个版本**的完整段落，更早的版本归档至独立文件。

### 目录结构

```text
CHANGELOG.md                                  # 根文件：保留最近 3 个版本 + 归档索引段
apps/docs/changelog/                          # 归档目录（VitePress srcDir 下，可在文档站点访问）
├── index.md                                  # 归档索引页
├── v0.9.2.md                                 # 各版本独立文件
├── v0.9.1.md
└── ...
```

### 根文件格式

根 `CHANGELOG.md` 末尾的"归档版本"段仅保留版本号链接与日期，不展开内容：

```markdown
## 归档版本

> 以下版本已归档至 [`../apps/docs/changelog/`](../apps/docs/changelog/)，点击版本号查看完整变更记录：

* **[0.9.2](apps/docs/changelog/v0.9.2.md)** - 2026-07-08
* **[0.9.1](apps/docs/changelog/v0.9.1.md)** - 2026-07-06
...
```

### 归档文件格式

每个归档文件以 `v<version>.md` 命名，包含返回根 CHANGELOG 的链接和原版本段完整内容：

```markdown
# v<version>

> [← 返回主 CHANGELOG](../guide/changelog.md)

## [<version>](https://github.com/lidaixingchen/brutxui-vue3/compare/v<previous>...v<version>) - <date>

[原版本段完整内容]
```

### VitePress 集成

VitePress 通过 `createChangelogSidebar()` 构建归档导航。[归档侧边栏实现](../../apps/docs/.vitepress/changelog-sidebar.ts)

- 扫描 `apps/docs/changelog/` 下以 `v主版本.次版本.补丁版本.md` 命名的归档文件
- 按 major 版本分组（如 `v0.x`、`v1.x`）
- 当前 major 默认展开，更早的 major 折叠
- 开发服务在归档文件新增或删除后同步侧边栏，生产构建读取当前归档目录

访问入口：文档站点侧边栏的"归档版本"分组（路径 `/changelog/`）。

### 维护流程与自动归档

发布新版本时，`pnpm changelog` 自动完成：

1. 生成新版本段并写入根 `CHANGELOG.md` 顶部
2. 滑动窗口裁剪：若主日志版本数超过 3 个，自动将最旧版本切分并写入 `apps/docs/changelog/v<version>.md`
3. 在根 `CHANGELOG.md` 末尾的"归档版本"段追加该版本的链接条目
4. 将该版本连入文档站归档索引 [apps/docs/changelog/index.md](../../apps/docs/changelog/index.md)

侧边栏自动包含并更新新归档文件，无需手动维护。

## Breaking Change 迁移文档规范

任何包含 breaking change 的发布都必须提供详尽的迁移指南，确保使用者能够低成本、确定性地完成升级。

### Commit 标记

- 标题行使用 `!` 标记 breaking：`feat(ui)!: 重命名 Button 的 variant 属性`
- 或在提交正文以 `BREAKING CHANGE: <描述>` 起始的段落标记，生成器将该段附在条目下。
- 需要发布多段迁移正文时，在普通提交正文之后另起一行写 `Migration:`，随后留一空行并填写 Markdown 迁移指南。迁移指南写在提交正文末尾，`Refs:`、`Co-authored-by:` 等 Git 尾注另起一段并紧跟其后。
- 根更新日志、文档站版本历史、归档和 GitHub 发行说明均保留该迁移正文。普通提交正文和 Git 尾注仅保留在提交记录中。

### 迁移指南模板

每个 breaking change 必须在 CHANGELOG 与 release notes 中按以下结构记录：

~~~~markdown
#### ⚠️ Breaking Change: <组件名> — <变更概述>

**影响范围**
- <受影响的 props / slots / events / 方法列表>

**变更原因**
- <为什么这个 breaking 是必要的>

**迁移步骤**

Before（旧 API）：
```vue
<template>
  <Button variant="primary" />
</template>
```

After（新 API）：
```vue
<template>
  <Button variant="default" />
</template>
```

**自动迁移可行性**
- <评估是否需要 codemod：例如"全局替换 `variant="primary"` 为 `variant="default"` 即可"，或"涉及类型推断，需手动检查">
~~~~

### 落地要求

- 没有 breaking change 的 release 可以省略此章节
- 单个 release 含多个 breaking change 时，每个组件独立成段
- 迁移步骤必须给出可复制的 before/after 代码片段，不允许仅文字描述
- "自动迁移可行性" 字段用于评估是否需要提供自动化 codemod 脚本或仅需手动检查与类型纠偏

## 供应链安全

GitHub Actions 工作流使用 SHA pin 锁定第三方 Action，由 [.github/dependabot.yml](../../.github/dependabot.yml) 自动管理升级（每周一开 PR）。

### Registry manifest 自动签名与不可变快照

发布链路会对 `registry-manifest.json` 做 Ed25519 签名，并生成版本化快照元数据，CLI 零配置即可验签官方 Registry：

- **Secret 配置**：仓库需配置 `BRUTX_REGISTRY_PRIVATE_KEY`（PKCS8 DER base64 单行）与 `BRUTX_REGISTRY_KEY_ID`（`official-v1`）。私钥对应公钥硬编码于 CLI 的 `OFFICIAL_PUBLIC_KEYS`（`packages/cli/src/lib/constants.ts`），**二者必须匹配**，否则 CLI 严格模式验签会失败
- **快照与动态元数据**：`brutx-registry-vue build` 编译时动态注入 UI 发布版本号与 Git HEAD commit，按规范化 JSON 计算覆盖 `name`、`schemaVersion`、`registryVersion`、`items`、`releaseTag` 与 `gitCommit` 的 integrity 摘要。CLI 使用该摘要和 `keyId` 对应的信任公钥验证签名。
- **签名与双通道分发**：发布流程在 CI 注入私钥自动完成签名。两个签名凭证须成对配置，候选必须通过内置公钥的严格验签才会上传。签名后的 manifest 与组件 JSON 随同版本 tarball 一并上传为 GitHub Release 资产，分别通过最新端点（`releases/latest/download`）与版本化历史端点（`releases/download/v<version>/`）分发。
- **本地构建**：Fork 和本地构建可生成未签名 Registry，常规消费者矩阵可继续使用本地 Registry。正式发布验收按阶段门禁验证签名。
- **双哈希不可变校验**：发布状态机针对 npm 已存在版本与发布清单生成 `SHA256SUMS`，并在发布中比对本地密封 tarball 与远程 npm 注册表的 `shasum` 与 `integrity`，彻底杜绝内容静默覆盖
