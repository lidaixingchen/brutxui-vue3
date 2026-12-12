# 发布架构与原理

从 Git 标签到 npm 和 GitHub Release 的分发由发布工作流协调。本页记录候选构建、发布状态恢复、版本与 CHANGELOG 生成及签名配置。每次发布按[发布流程](./RELEASE.md)操作。

## 版本发布链路

推送匹配 `v*` 的标签会触发 Publish 工作流。工作流先核对标签关联的 CI 和构建候选，再由发布协调器验收并分发。[Publish 工作流](../../.github/workflows/publish.yml)

### 标签、CI 和候选验收

云端发布先确认 tag 提交可从 `main` 到达，并绑定 `main` push 事件中同一提交的成功 CI。CI 承担类型、样式、测试、浏览器、包契约与真实消费者检查。发布协调器还会在首次写入 GitHub 或 npm 之前，使用冻结的消费者锁文件对本次待分发的两个 tarball 运行 U1、C1、C3。

发布端依次执行只读生成检查，构建 UI、CLI 和 Registry 候选，检查未消费的 Changeset，并从根 CHANGELOG 提取发行说明。Registry 构建保持独立执行，签名凭证在候选构建步骤成对注入。文档站构建由 CI 的站点作业执行，部署工作流下载并发布该产物。

本地 `pnpm release:check` 验收当前工作区及 U1/C1。main push CI 对标签所指提交验收 U1/C1/C3。发布协调器用本次待分发的归档文件再验收这三个场景。

### 六个发布阶段

发布协调器按以下顺序验收并分发候选。[发布协调器实现](../../scripts/release/release-coordinator.mjs)

1. **`PREPARED`**：先清理并重建 staging 目录，再通过与 CI 消费者任务共用的归档入口打包 `build:artifact` 的输出。归档阶段禁用打包钩子。协调器收集 Registry 产物，生成 `release-manifest.json` 与 `SHA256SUMS`，将候选复制到发布协调器专用的临时目录，再核对已发布的精确版本和公开资产。候选 Registry 复用构建时的快照校验，核对条目、索引、清单与 CycloneDX 1.5 SBOM 的来源绑定。U1、C1 和 C3 从这批候选派生的独立副本安装 tarball。场景证据和矩阵生成的 `consumer-results.json` 保存在 staging 的 `consumers/` 下，也可用 `BRUTX_CONSUMER_EVIDENCE_DIR` 指定保存目录。C1 和 C3 通过回环 HTTP 读取发布协调器保留的 Registry 文件，使用候选 CLI 的严格模式与内置公钥验签。C1 核对 Registry 版本、tag、提交和签名清单中的所有条目。任一验收失败即终止发布。
2. **`DRAFT_ASSETS_READY`**：协调器清理当前候选未包含的草稿资产，并将通过验收的 Registry、tarball 和发布清单整组上传。恢复已公开的 Release 时，协调器在准备阶段批量下载资产，比对发布清单中的版本、提交和资产声明，并逐件比对其余资产内容。缺少两项签名凭证时，仅当已公开的 Registry 清单移除签名与密钥 ID 后与本次构建清单一致，才可采用已公开的签名清单继续核对和严格验收。公开资产与消费者验收均通过后，协调器将已验收的签名 Registry 清单、原发布清单与 `SHA256SUMS` 保存至 staging。发布清单保留原发布环境。
3. **`NPM_PACKAGES_READY`**：使用 `brutx-staging` 标签上传密封 tarball，并确认 npm 可查询到两个包的精确版本。恢复时核对已上传版本的 shasum 和 integrity。上传报错后，精确版本及包身份核验通过才继续。
4. **`RELEASE_PUBLISHED`**：两个精确版本可查询后，以 `make_latest: "false"` 公开 GitHub Release 的版本化资产，同时同步当前候选的发行说明。仓库首发时，GitHub 可能自动选取这份正式 Release 作为 `latest`。
5. **`CHANNELS_ADVANCED`**：依次推进并核验两个 npm 包的渠道。正式版本使用 `latest`，随后更新 GitHub Release 的 `make_latest: "true"`。预发布版本使用去掉末尾序号后的完整渠道名，例如 `beta.2` 和 `beta-next.1` 分别推进 `beta` 和 `beta-next`。若预发布渠道名等于 `latest`、`brutx-staging`，或可解析为语义化版本范围，则使用 `next`。发布清单记录实际采用的 npm 渠道，GitHub Release 保留预发布标记。协调器每次写入前按语义化版本比较目标与当前渠道，保留等于或高于目标的版本。
6. **`COMPLETED`**：输出已完成阶段、新发布包和恢复时核验的包。

GitHub Release、npm 包与渠道分别写入。重跑时协调器读取各渠道的实际状态，继续尚未完成的更新。公开渠道查询均成功后才开始写入，并在每次推进前重新读取对应渠道。所有写入者共同使用 `publish-global` 并发组时，渠道的读取与写入由发布工作流串行协调。

`candidate-manifest.json` 使用 `tarballFile` 记录与清单同目录的包文件名。候选目录可以整体搬迁，两个包都必须在清单所在目录下可用，缺失任一个即终止消费者验收。

使用 `node scripts/release/release-coordinator.mjs --dry-run` 可预览版本和渠道。预览仅读取本地包版本并输出计划。
使用 `pnpm test:release` 验证协调器状态与发布工具。

主分支 push 运行发布测试。PR 按合并基点后的变更选取发布测试，范围包括发布脚本、候选归档与 Registry 服务、CLI 严格验签夹具，以及 Registry 构建、签名和校验入口。现有工具检查作业运行发布测试，由 Registry 构建入口签发测试产物，使用发布协调器验证 SBOM，再由 CLI 严格验签。

## Changesets 版本计划与提交

### 计算与应用版本计划

1. **声明变更**：PR 时通过 `pnpm changeset` 交互式生成 `.changeset/*.md` 文件，描述变更类型（major/minor/patch）和变更内容
2. **版本提升**：合并 PR 后运行 `pnpm release:prepare`，依据当前工作区的全部声明、依赖和预发布状态计算 Changesets 版本计划，确认 UI 版本会提升，且对应的发行 tag 尚未存在。在当前提交的隔离副本调用 `changeset version` 得到各包版本、CHANGELOG、声明消费及提交信息。将确切的版本与根日志计划保存在 Git 公共目录，再使用独立索引提交 `chore(release): 更新工作区版本`，正文列出本次变更包与目标版本。

当 PR 修改 UI 或 CLI 的 `src/` 或 `package.json` 时，CI 比较合并基点与 PR 分支提交以识别新增声明，再以目标提交为基线，用 Changesets 在 GitHub 的合并结果上计算版本计划。至少一份新增声明须为可参与版本提升的工作区包指定 `major`、`minor` 或 `patch`。符合豁免条件时，可在 PR 标题使用 `[no-changeset]`。

发布准备读取 `.changeset/pre.json` 的 `mode` 和 `tag`，以及 `.changeset/pre/` 内已进入预发布的声明。活跃的预发布渠道使用单段 SemVer 标识，Changesets 将序号追加在渠道后的第一个点号之后，并在下轮从该位置递增。预发布期间只消费待发布声明，退出预发布时将这些已处理声明纳入正式版本计划。

`release:prepare` 的 CHANGELOG 提交只包含根 `CHANGELOG.md`、本次新生成的版本归档文件、随归档更新的索引页，以及文档站版本历史页。版本与根日志均按计划逐文件原子替换。提交钩子在原工作树运行，读取本次提交的独立索引。脚本核对提交的父级和内容，锁定目标引用后检查当前分支和父提交，再提交引用事务。随后 Git 以独立的索引事务合并提交前后的树，冲突时保留原暂存内容以及已写入的工作树文件。发布计划留在 Git 公共目录，重跑时识别已完成的提交并继续同步索引。

### Changeset Commit 与 CI 发布触发契约

[Changesets 配置](../../.changeset/config.json)的 `commit` 指向相对配置文件解析的 `../scripts/release/changeset-commit.mjs`。生成器使用 `docs(changeset): 记录版本变更` 和 `chore(release): 更新工作区版本` 作为标题，将变更摘要与包版本写在正文。提交继续触发正常 CI。[提交信息生成器](../../scripts/release/changeset-commit.mjs)

`pnpm test:release` 会在隔离 Git 工作区执行 Changesets 版本提升与提交钩子，检查生成信息能否通过 commitlint。提交类型、作用域和破坏性变更写法见[提交信息规范](./COMMIT_CONVENTION.md)。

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

根 CHANGELOG 保留最近三个正式版本的完整段落。更早的正式版本归档到文档站，预发布版本沿用根文件中的对应段落。

当正式版本超出保留数量时，`pnpm changelog` 将较早的完整版本段写入 `apps/docs/changelog/v<version>.md`，并更新根 CHANGELOG 的归档版本索引和[站点归档索引](../../apps/docs/changelog/index.md)。归档文件保留原版本段、日期、对比链接和迁移正文，并附上返回主 CHANGELOG 页的链接。

文档站按主版本分组展示归档。当前主版本默认展开。开发服务在归档文件新增或删除时同步侧边栏，生产构建读取当前目录。[归档侧边栏实现](../../apps/docs/.vitepress/changelog-sidebar.ts)

## Breaking Change 迁移文档规范

破坏性变更需要在版本记录和发行说明中提供对应的迁移步骤。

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

- 单个 release 含多个 breaking change 时，每个组件独立成段
- 提供可复制的修改前后代码片段
- "自动迁移可行性" 字段用于评估是否需要提供自动化 codemod 脚本或仅需手动检查与类型纠偏

## 供应链安全

GitHub Actions 通过提交 SHA 固定第三方 Action 版本，由 Dependabot 提交更新。[Dependabot 配置](../../.github/dependabot.yml)

### Registry 签名与快照

- 成对配置 `BRUTX_REGISTRY_PRIVATE_KEY` 与 `BRUTX_REGISTRY_KEY_ID`。私钥使用单行 base64 编码的 PKCS8 DER。当前官方密钥 ID 为 `official-v1`。凭证须匹配候选 CLI 内置的 `OFFICIAL_PUBLIC_KEYS`。不匹配时严格验签失败。[CLI 可信密钥](../../packages/cli/src/lib/constants.ts)
- 发布工作流将凭证注入候选构建。Registry 清单记录 UI 发行版本、Git 提交与条目，CLI 按 `keyId` 选择公钥对清单执行 Ed25519 验签。候选必须通过严格验签后才上传。
- 已签名的清单、条目、SBOM 和 tarball 作为 Release 资产分发。最新端点为 `releases/latest/download`，历史快照按 `releases/download/v<version>/` 读取。
- 本地工作区或 fork 可构建未签名 Registry，供本地消费者场景使用。正式发布验收使用具有官方签名的候选。

发布协调器写出 `release-manifest.json` 与 `SHA256SUMS`。重跑时以精确版本查询 npm，比较服务端的 `shasum`、`integrity` 与候选 tarball。公开的 Release 还会逐件校对已发布资产。候选与远端内容不一致时，该次运行停止。
