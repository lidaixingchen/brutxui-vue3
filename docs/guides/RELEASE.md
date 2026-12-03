# 发布流程

> 发布系统**原理**与一次性配置（供应链签名、归档机制、脚本工作原理）见 [发布架构与原理](RELEASE_ARCHITECTURE.md)。本文档只讲"每次发布怎么做"。

## 速查清单（TL;DR）

在 main 分支用 `git status` 审视工作区，确保本次发布改动全部已提交，然后执行以下命令。
若本批仍缺 Changeset，先运行 `pnpm changeset` 声明并确认变更已提交。

```bash
pnpm release:prepare       # 守卫、提升版本、生成包和根 CHANGELOG，并自动提交
pnpm release:check         # 本地门禁检验，也可用 pnpm release
pnpm release:tag           # 读取 UI 版本并创建附注标签 v<version>
git push --no-follow-tags origin main       # 推送待发布提交
gh run list --workflow ci.yml --branch main --event push --commit "$(git rev-parse 'refs/tags/v<version>^{commit}')"
gh run watch <run-id> --exit-status  # 等待该提交的 CI 成功
git push --no-follow-tags origin refs/tags/v<version>:refs/tags/v<version>  # 推送本次发行 tag
```

> [!NOTE]
> - 发布后核对 GitHub Actions 的 **Publish** run 是否成功、npm 是否真的出新版本（`brutx-ui-vue` / `brutx-vue`）。
> - 发布中断或产物需要补修时，参见 [发布后修复](#发布后修复)。

## 版本发布（操作手册）

### 核心命令

|命令|作用|
|---|---|
|`pnpm changeset`|交互式声明变更（PR 时使用）|
|`pnpm release:prepare`|版本准备：守卫 + `version-packages` + 根 CHANGELOG + 自动提交|
|`pnpm release:check`|运行构建、单测、类型与 lint 检查、静态契约、U1/C1 消费者场景和发布测试（也可用 `pnpm release`）|
|`pnpm release:tag`|读取当前 UI 包版本，在当前提交创建附注标签 `v<version>`，支持 `--dry-run` 预演和 `--force` 重打|
|`pnpm test:release`|发布协调状态机与工具链 provenance 单独演练测试|
|`pnpm changelog[:dry]`|单独生成/预览根 CHANGELOG（`release:prepare` 已内置，一般无需手动）|

### 发布步骤

1. **前置检查**
   - 工作区必须干净（`release:prepare` 会自动拦截已跟踪文件的未提交改动，未跟踪文件仅警告）——严禁在留有未提交组件代码时发布，否则产物不完整
   - 有未声明的变更先运行 `pnpm changeset`，并提交本次发布的声明。
   - 检查 `pnpm-lock.yaml`：若只改包自身 `version` 且 lockfile 无变化，可不提交 lockfile；若改了 `dependencies` / `devDependencies` / `peerDependencies` 或 lockfile 自动变化，必须提交同步后的 lockfile
   - **四处一致**：任何影响组件安装、注册表生成或发布产物的改动，都要同步检查 `packages/ui/`、`packages/shared/`、`packages/registry/`、`packages/cli/`（源码、组件元数据、registry 构建脚本、CLI 安装复制逻辑）

2. **`pnpm release:prepare`**：一条命令完成版本准备
   - 守卫检查工作区与 Changesets 版本计划。本批计划必须提升 UI 版本，且目标 `v<version>` tag 尚未存在。CLI 可以独立提交变更声明。若整批仅含 CLI 变化，补充 UI patch 声明并写明该批交付的 CLI 修复。守卫失败时，版本、声明和当前提交都保留。
   - 使用 `pnpm release:prepare --dry-run` 预览本批计划的发行 tag。预演在隔离副本执行版本计算，原工作区和暂存区保持原状。
   - 预发布状态由 Changesets 管理。进入或退出预发布后，先提交 `.changeset/pre.json`，再运行发布准备。若脚本提示状态格式过旧，先单独运行 `pnpm changeset status`，核对 `.changeset/pre.json` 和 `.changeset/pre/` 的变更并提交，再重试发布准备。
   - 进入预发布时，使用单段 SemVer 渠道名，例如 `pnpm changeset pre enter preview-next`。渠道名可包含英文字母、数字和连字符，纯数字标识遵循 SemVer 的前导零规则。Changesets 使用预发布后缀中第一个点号后的字段递增序号，活跃的预发布状态须在实际版本提升前通过渠道名检查。
   - Changesets 在当前提交的隔离副本中生成版本号、各包 CHANGELOG 和声明消费结果。脚本在 Git 公共目录保存版本与根日志文件的原始内容及目标内容，然后逐项写入并提交。版本提交为 `chore(release): 更新工作区版本`，正文列出本次变更包与目标版本。
   - Changesets 的变更声明与版本提交均由[项目提交信息生成器](../../scripts/release/changeset-commit.mjs)生成，遵循中文 Conventional Commits 格式并通过同一套 commitlint 校验；生成器不追加 `[skip ci]`
   - 使用内置 Changelog 生成器更新根 CHANGELOG 并归档旧版本。
   - 自动提交根 CHANGELOG（`docs: 更新根 CHANGELOG 至 <version>[并归档 ...]`）
   - 版本或根日志阶段中断时，修复失败原因后，在原工作树切回发起发布时的 Git 引用，重跑 `pnpm release:prepare`。脚本根据已记录的计划继续完成提交或原暂存区同步，保留无关的暂存和未暂存改动。若暂存区同步失败，当前引用可能已经指向本阶段的发布提交。若发起分支存在并发提交，先核对提交与本次计划。发布路径或 Changesets 输入如有本地冲突，先保留并移开这些改动。该仓库的所有 Git 工作树均须等发布准备完成后才可打 tag。

3. **`pnpm release:check`（或 `pnpm release`）**：本地发布门禁检验
   - 执行 `pnpm exec turbo run build:artifact test typecheck:source lint:source`
   - 运行静态契约检查（`check:contracts`）
   - 运行默认消费者安装构建场景 U1/C1（`pnpm test:consumers`）。main push CI 和云端发布协调器均验收 U1/C1/C3。
   - 运行发布状态机与 provenance 演练（`test:release`）
   - 每轮检查启动时都会更新 `tmp/release-check.json`。打 tag 或预演时，仅在最近开始的一轮已通过且对应当前提交时显示通过提示。

4. **`pnpm release:tag`**：检查发布准备已完成及已跟踪文件干净，再为当前提交创建 UI 版本对应的 `v<version>` tag。UI 与 CLI 共用发行 tag。若 tag 已存在且指向当前提交，自动视为已完成。

5. **推送**：先执行 `git push --no-follow-tags origin main` 并等待同一提交的 CI 成功，再执行 `git push --no-follow-tags origin refs/tags/v<version>:refs/tags/v<version>`。发布工作流绑定该 CI 记录，随后构建签名产物并调用云端发布状态机协调器（`publish.yml`）。若对应 CI 正在运行，发布工作流等待其结果。

6. **发布后核对**：确认 GitHub Actions 的 Publish run 成功，npm 上 `brutx-ui-vue` / `brutx-vue` 出新版本

### 发布后修复

- 发布中断时，在 GitHub Actions 重跑对应的 Publish run。发布协调器校验待分发 Registry 快照及其 CycloneDX 1.5 SBOM，再对两个候选 tarball 执行 U1、C1、C3。候选 CLI 严格校验 Registry 的签名、版本和条目。草稿资产在验收通过后按当前候选整组重新上传。已公开的资产先与本次候选逐件核对。两个 npm 精确版本均可查询后，协调器才继续公开 Release 和推进渠道。公开草稿时同时写入当前候选的发行说明，已公开的发行说明在重跑时保留。渠道保留等于或高于目标的版本。
- 重跑使用历史 tag 当时的工作流和协调器。渠道版本保护适用于采用当前协调器的 Publish run。更早的协调器可能将渠道回拨到旧版本。
- 重打 tag 前，先停止该 tag 正在运行或排队的 Publish run，再确认 GitHub Release 尚未公开，且本次候选的 npm 包尚未发布。使用 `brutx-staging` 上传的精确版本已可访问，同样属于发布。满足条件时，可用 `pnpm release:tag --force` 将 tag 重打到已通过 CI 的修复提交。重打后执行 `git push --no-follow-tags origin +refs/tags/v<version>:refs/tags/v<version>`，仅更新本次发行 tag。已分发的产物需要补修时，提交修复并准备新版本与 tag。

## 体积报告与按需导入预算

云端 CI 在 UI 检查中执行 `pnpm --filter brutx-ui-vue size`。本地检查前先完成 UI 生产构建：

```bash
pnpm --filter brutx-ui-vue build:artifact
pnpm --filter brutx-ui-vue size
```

- **完整 ESM 入口与全量 CSS**：持续输出压缩体积，审查变更带来的增长；这两项不设置固定体积上限。
- **按需导入入口**：保留硬预算，目前覆盖从根入口引入 Button 的摇树结果。超过预算会使命令与 CI 检查失败。
- **构建或测量失败**：继续按错误处理，不能用体积报告策略忽略产物缺失、解析失败等问题。

检查项与按需导入预算以 [UI 包的 `size-limit` 配置](../../packages/ui/package.json)为准；使用 `pnpm --filter brutx-ui-vue size:why` 分析增长来源。

## 防坑 Checklist

- [ ] 工作区干净（有未提交改动时 `release:prepare` 会中止）
- [ ] 四处一致：ui / shared / registry / cli 的源码、元数据、构建脚本、CLI 复制逻辑
- [ ] lockfile 已同步（依赖变更时）
- [ ] 严禁本地直接向 npm 发布：统一由 CI 发布状态机协调器完成，确保产物密封封存、SHA256SUMS 与 provenance 证据一致。
- [ ] 自动版本提交已通过 commitlint；提交失败时先修复原因，确认版本、包 CHANGELOG 与 Changeset 消费结果已提交后再进入后续步骤
- [ ] 发布后核对 Publish run 与 npm 版本

## Changelog 体系概览

- **各包 CHANGELOG**（`packages/ui/CHANGELOG.md` 等）：由 changeset 在 `version-packages` 时生成
- **根 CHANGELOG.md** 由 `scripts/release/generate-changelog.mjs` 汇总 Conventional Commits。正式版本从上一个正式 tag 开始汇总，预发布版本从最近的发行 tag 开始汇总。根文件保留最近 3 个正式版本，更早的正式版本自动归档至 `apps/docs/changelog/`。
- 对同一版本执行 `pnpm changelog --date <日期>`、`--from <起始引用>` 或 `--scope <提交作用域>` 时，会重新生成该版本段落。
- 工作原理与注意事项见 [发布架构与原理](RELEASE_ARCHITECTURE.md#根-changelogmd-生成)

## Breaking Change 迁移文档规范

任何包含 breaking change 的发布必须提供迁移指南（影响范围 / 变更原因 / before-after 迁移代码 / 自动迁移可行性评估），在 CHANGELOG 与 release notes 中按模板记录。完整模板与落地要求见 [发布架构与原理](RELEASE_ARCHITECTURE.md#breaking-change-迁移文档规范)。

## 供应链安全

GitHub Actions 使用 SHA pin 锁定第三方 Action（dependabot 每周一自动升级）；`registry-manifest.json` 发布时由 CI 注入私钥自动做 Ed25519 签名，CLI 零配置验签官方 Registry。详见 [发布架构与原理](RELEASE_ARCHITECTURE.md#供应链安全)。
