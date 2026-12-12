# 发布流程

在 main 分支准备版本，完成本地检查后推送待发布提交。确认同一提交的 main push CI 成功，再推送发行标签触发 GitHub Actions 的 Publish 工作流。[发布架构与原理](RELEASE_ARCHITECTURE.md)

## 发布步骤

### 准备版本

1. 用 `git status` 核对工作区。本次改动和对应的 Changeset 声明都须提交。若依赖声明变化，检查提交中是否包含同步后的 `pnpm-lock.yaml`。影响源码安装时，核对 UI、共享元数据、Registry 构建与 CLI 安装的相应改动。
2. 运行 `pnpm release:prepare --dry-run` 预览版本与标签。计划须提升 UI 版本，且目标标签尚未存在。CLI 可单独记录变更声明。只有 CLI 改动时，加一份 UI patch 声明，写明同批交付的 CLI 修复。
3. 运行 `pnpm release:prepare`。脚本消费 Changeset，在当前提交的隔离副本中计算各包版本，更新各包及根 CHANGELOG，随后创建版本和根日志提交。已跟踪文件存在未提交修改时，脚本暂停。未跟踪文件会产生提示。
4. 核对 `chore(release): 更新工作区版本` 与根 CHANGELOG 提交，确认版本、变更声明的消费结果和发行说明符合预期。

预发布状态由 Changesets 管理。进入预发布可使用 `pnpm changeset pre enter preview-next`。渠道名使用单段 SemVer 标识，可由字母、数字和连字符组成，纯数字遵循 SemVer 的前导零规则。进入或退出预发布后先提交 `.changeset/pre.json`。若准备脚本报告预发布状态格式过旧，运行 `pnpm changeset status`，核对并提交 `.changeset/pre.json` 与 `.changeset/pre/` 的变更后重试。

**准备阶段中断时**，保留相关修改并回到发起发布的工作树和 Git 引用，修复问题后重跑 `pnpm release:prepare`。脚本使用已保存的计划继续未完成的提交或索引同步。暂存区同步失败时，当前引用可能已经指向该阶段的发布提交。分支有并发提交时先检查提交与发布计划。若发布路径或 Changesets 输入存在本地冲突，先保存并移开冲突改动。待准备流程完成后再打标签。

### 本地检查与标签

```bash
pnpm release:check
pnpm release:tag
```

`pnpm release` 是 `pnpm release:check` 的别名。它执行包构建与单测、类型和 lint、静态契约、U1/C1 消费者场景，以及发布工具测试。检查记录位于 `tmp/release-check.json`。创建标签或预览时，只有最近启动的本地检查通过且对应当前提交，才会显示本地通过提示。

`pnpm release:tag` 检查当前发布准备状态和已跟踪文件，然后按 UI 版本创建附注标签 `v<version>`。已存在同名标签且指向当前提交时视为完成。UI 和 CLI 共用发行标签，各包版本以自己的 `package.json` 为准。需要先确认标签时可用 `pnpm release:tag --dry-run`。

### 推送 main 并等待 CI

用实际版本替换命令中的 `v<version>`，用列表返回的运行 ID 替换 `<run-id>`。

```bash
git push --no-follow-tags origin main
gh run list --workflow ci.yml --branch main --event push --commit "$(git rev-parse 'refs/tags/v<version>^{commit}')"
gh run watch <run-id> --exit-status
```

发版以标签所指的同一提交通过 main push CI 为准。main push CI 和云端发布协调器都验收 U1/C1/C3。发布工作流也会核对匹配的 CI 记录，如果对应 CI 仍在执行，会等待结果。

### 推送标签并核对交付

```bash
git push --no-follow-tags origin refs/tags/v<version>:refs/tags/v<version>
```

Publish 工作流构建候选包与签名注册表，验收后按阶段发布。使用 `gh run list --workflow publish.yml` 查找本次 Publish 运行。先确认运行成功，再检查 GitHub Release 与注册表资产，以及 `brutx-ui-vue`、`brutx-vue` 的精确版本均可从 npm 查询。两个包的目标版本和渠道以发布清单为准。常规发布通过工作流写入 GitHub Release 与 npm，确保同一候选经消费者验收后再分发。

### 发布后修复

- **发布中断**。在 GitHub Actions 重跑该标签对应的 Publish run。协调器重新验收候选包与 Registry，补齐未完成的阶段。草稿资产在通过验收后按当前候选整组更新。已公开资产会逐件核对，公开的发行说明会保留。
- **历史发布**。重跑使用历史标签中的工作流和协调器。当前协调器保留等于或高于目标的渠道版本。早期版本可能回拨渠道，重跑前先核对其行为。
- **候选尚未分发**。先停止该标签正在运行或排队的 Publish run。确认 GitHub Release 仍未公开，且两个候选 npm 精确版本均未发布。用 `brutx-staging` 上传后精确版本已经可访问，也属于发布。满足条件时，可用 `pnpm release:tag --force` 将标签移到通过 CI 的修复提交。用 `git push --no-follow-tags origin +refs/tags/v<version>:refs/tags/v<version>` 更新本次发行标签。
- **产物已经分发**。提交修复，准备新版本与标签。

## 体积报告与按需导入预算

在完成 UI 生产构建后运行体积检查。云端 CI 在 UI 检查中运行同一命令。

```bash
pnpm --filter brutx-ui-vue build:artifact
pnpm --filter brutx-ui-vue size
```

完整 ESM 入口和全量 CSS 输出压缩体积供审查。按需入口检查固定预算，目前覆盖从根入口引入 Button 的摇树结果，超过预算会使命令和 CI 失败。产物缺失或测量失败同样会报错。用 `pnpm --filter brutx-ui-vue size:why` 分析增长来源。[UI 包体积配置](../../packages/ui/package.json)

## CHANGELOG 与发行说明

各包 CHANGELOG 由 Changesets 在提升版本时生成。根 CHANGELOG 从 Conventional Commits 提取变更，可用 `pnpm changelog:dry` 预览。正式版本以先前的正式 tag 为起点，预发布可以参照更早的预发布或正式 tag。归档范围、重算指定版本和 GitHub 发行说明生成见[根 CHANGELOG 机制](RELEASE_ARCHITECTURE.md#根-changelogmd-生成)。

## Breaking Change 迁移文档规范

破坏性变更记录影响范围、原因、迁移前后代码及自动迁移可行性。发布时这些内容会进入 CHANGELOG 和 GitHub 发行说明。[迁移正文的提交格式和模板](RELEASE_ARCHITECTURE.md#breaking-change-迁移文档规范)

## 供应链安全

配置 Registry 签名、检查候选物料清单或核对发布凭据时，见[发布架构的供应链配置](RELEASE_ARCHITECTURE.md#供应链安全)。
