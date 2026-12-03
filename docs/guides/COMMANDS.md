# BrutxUI 完整指令参考手册

> 本指南是 BrutxUI 工程指令体系的常青参考手册。用于收纳低频、专项、发布、性能压测与底层契约检查指令。日常高频开发自检请以 [`AGENTS.md`](../../AGENTS.md) 为准。

---

## 一、 指令分层治理架构

为保持 Agent 与开发者的心智聚焦，工程指令遵循 **“高频聚焦主表，低频沉淀手册”** 的分层设计原则：

- **第一层：日常高频指令（收纳于 [`AGENTS.md`](../../AGENTS.md)）**
  - 单测：`pnpm --filter <pkg> test <path>`
  - 修复：在所属包运行 `pnpm exec eslint <file> --fix`
  - 类型：`pnpm --filter <pkg> typecheck`
  - 门禁：`pnpm check:contracts`（静态契约并发检查）、`pnpm check:docs`（文档健康度并发检查）
  - 归档：`pnpm doc:archive`（方案完工一键物理迁移、状态固化与知识地图全景自愈）
  - 脚手架：`pnpm generate:*`
- **第二层：低频与专项运维指令（收纳于本文档）**
  - 版本发布与 Changeset 治理
  - 性能基准与 PR 比对
  - 产物深度排障与体积分析
  - 底层契约单项执行与基线维护

---

## 二、 版本发布流水线

本项目生产发布采用 **GitHub Actions 自动化流水线（Tag 驱动）**，禁止在本地开发机直接运行 `changeset publish`（本地缺少官方签名私钥，会绕过一致性门禁与资产同步）。

### 1. 标准发版时序

```text
pnpm changeset → pnpm release:prepare → pnpm release:check → pnpm release:tag
git push --no-follow-tags origin main → 等待同一提交 CI 成功 → git push --no-follow-tags origin refs/tags/v<version>:refs/tags/v<version> → 云端发布
```

### 2. 发布相关命令

| 指令 | 说明 | 执行位置 |
| --- | --- | --- |
| `pnpm changeset` | 交互式生成变更说明文档（放入 `.changeset/*.md`，PR 阶段执行） | 根目录 |
| `pnpm release:prepare` | 发布准备一体化：工作区守卫 + 消费 changeset 升级版本 + 生成包与根 CHANGELOG 并自动提交 | 根目录 |
| `pnpm release:check` | 本地发布门禁（构建、单测、类型、lint、静态契约、U1/C1 消费者场景、发布测试，也可用 `pnpm release`） | 根目录 |
| `pnpm release:tag` | 基于当前 UI 包版本打本地 Git Tag `v<version>`（`--dry-run` 预演，`--force` 重打） | 根目录 |
| `pnpm version-packages` | 底层调用 `changeset version`（`release:prepare` 已内置，无需手动前置运行） | 根目录 |
| `pnpm changelog` | 单独生成根 `CHANGELOG.md` 最新版本段（`release:prepare` 已内置，通常无需手动） | 根目录 |
| `pnpm changelog:dry` | 预览即将生成的 changelog 内容，不写入文件 | 根目录 |
| `pnpm test:release` | 发布状态机协调器与 provenance 演练测试 | 根目录 |
| `pnpm test:consumers` | 真实消费者安装构建矩阵：默认 U1/C1；`--all` 运行 U1/C1/C3；`--filter U1` 聚焦场景；`--parallel --all` 共用候选包并以最多两个子进程并发运行 | 根目录 |

详细发布规范参见 [发布流程与 Changelog 指南](RELEASE.md)。

---

## 三、 性能基准与压测体系

针对运行时开销敏感的模块（如虚拟滚动、复杂选择器、CVA 变体组装），工程内置了基准测试与 PR 回归对比体系。

### 1. 基准测试执行

| 指令 | 说明 | 执行位置 |
| --- | --- | --- |
| `pnpm bench` | Turbo 并行运行所有子包基准测试（Node 环境） | 根目录 |
| `pnpm --filter brutx-ui-vue bench:json bench.json` | 导出 UI 组件基准测试结果为 JSON（用于基准对齐） | 根目录 |
| `pnpm --filter brutx-registry-vue bench` | 压测 Registry 生成引擎构建耗时 | 根目录 |

### 2. 生产消费者成本

先完成构建并打包候选 UI，使用固定的消费者依赖锁文件运行：

```bash
pnpm exec tsx packages/ui/perf/cost-runner.ts --artifact <UI-tarball> --output <结果目录> --assert-resources
```

结果包含 JS/CSS 的 raw、gzip、Brotli 字节，静态与动态依赖闭包，以及真实 Chromium 的生命周期资源和 p50/p95。`BRUTX_CHROMIUM_EXECUTABLE` 可指定浏览器路径。计时保留全部测量样本并作为报告项；字节预算由 `size` 校验，资源数量由 `--assert-resources` 校验。聚合样式成本单独统计。

U1/C1/C3 可通过 `--artifacts <候选目录或 manifest>` 复用同一次构建与打包的候选产物。消费者锁模板位于 `packages/cli/scripts/fixtures/consumers/`，成本锁模板位于 `packages/ui/perf/fixtures/`。冻结安装前会对照候选压缩包内的依赖声明，并在场景的安装锁文件中填入候选包的实际版本和产物摘要。候选包只变更自身版本时可继续使用同一份模板，第三方依赖沿用各场景的锁定版本。候选包的依赖声明变化后，设置 `BRUTX_UPDATE_CONSUMER_LOCKS=1` 运行对应命令并审查锁文件差异。使用 `pnpm test:consumers --all --artifacts <候选目录>` 可在同一轮刷新 U1、C1 和 C3，C1 和 C3 使用同一份 CLI 候选包及各自的锁定版本。UI 成本场景通过上方的成本命令刷新。

### 3. 基准回归比对（`scripts/bench-diff.mjs`）

在 CI 或本地对比两个版本的性能基准（通常为 main 分支 baseline 与 PR 分支）：

```bash
node scripts/bench-diff.mjs <main-bench.json> <pr-bench.json>
```

- **信息报告阈值**：
  - `|delta| < 5%`：视为正常噪声范围；
  - `delta < -5%`：疑似性能回归；
  - `delta > 5%`：报告性能提升。

Bench 要求两份结果包含同一组有效测量；缺失、损坏或测试项不完整会使工作流失败，计时变化只作信息报告。PR 基线绑定精确 base SHA。

---

## 四、 包体积与产物深度诊断

针对构建产物（`dist/`）的体积膨胀与模块隔离性，提供专项分析工具（**执行前需确保已完成 `pnpm build`**）。

| 指令 | 说明 | 执行位置 |
| --- | --- | --- |
| `pnpm --filter brutx-ui-vue size` | 输出完整 ESM、Button 按需入口与 CSS 体积，仅按需入口检查硬预算 | 根目录 |
| `pnpm --filter brutx-ui-vue size:why` | 打开可视化打包分析器，定位体积增长的具体模块与依赖 | 根目录 |
| `pnpm --filter brutx-ui-vue check:isolation` | 检查产物依赖隔离性，防止未外部化的重型库被打包进 dist | 根目录 |
| `pnpm --filter brutx-ui-vue test:package` | 检查工作区生产产物的公开入口解析与加载 | 根目录 |
| `pnpm test:consumers --filter U1` | 安装候选 UI tarball，核对公开入口、声明映射所指源码与坐标，并运行消费端类型检查和构建 | 根目录 |

---

## 五、 门禁工具协议与底层逃生通道

### 0. 统一门禁的双模态协议（Agent Result Envelope）
门禁命令 `pnpm check:contracts` 与 `pnpm check:docs` 基于底层调度引擎（[`scripts/lib/guard-runner.mjs`](../../scripts/lib/guard-runner.mjs)）并发执行，默认采用 **Unix 沉默原则**（全绿仅极简单行输出）。针对 Agent 自动化自愈与机器调用，支持 `--json` 标志输出标准 **Result Envelope** 结构：
- **状态机**：严格限定为 `success`、`partial_success`、`error`；
- **控制与自愈（`control.suggested_actions`）**：在违规时精准返回修复命令（如 `fix_command`）与操作引导，无需解析自然语言；
- **副作用声明（`effect`）**：明确标识当前操作是否产生了文件修改（如 `--fix` 自愈链接）；
- **用法**：`pnpm check:contracts --json` 或 `pnpm check:docs --json`（详细日志加 `-v`，引擎单测运行 `node --test scripts/lib/guard-runner.test.mjs`）。

---

### 底层单项检查
当需要单独排查特定规则时，可使用以下底层命令：

### 1. 幽灵依赖守卫（Phantom Dependencies）
- **单独检查**：`node scripts/scan-phantom-deps.mjs` 或 `pnpm check:deps`
- **规则说明**：基于 AST 静态扫描 Monorepo 6 个包的源码与脚本，严禁直接引用未在自身 `package.json` 中声明的依赖。

### 2. 设计令牌 Fallback 审计
- **单独检查**：`pnpm --filter brutx-ui-vue audit:fallback`
- **自动修复**：`pnpm --filter brutx-ui-vue audit:fallback:fix`（自动补全缺失的 fallback 值）

### 3. 已废弃工具类防回潮
- **单独检查**：`pnpm --filter brutx-ui-vue check:deprecated`

### 4. Tailwind `@source` 类名字面量
- **单独检查**：`pnpm --filter brutx-ui-vue check:class-literals`
- **规则说明**：检查所有动态拼接产出的类名是否在源码中以完整字面量存在，防止 Tailwind v4 扫描器丢失样式。

### 5. 公开契约与源码依赖
- **单独检查**：`pnpm --filter brutx-ui-vue generate -- --check`
- **规则说明**：校验 `api-contract.ts`、真实源码符号及全部公共入口投影的一致性。`pnpm check:api-dependencies` 检查模块归属、依赖方向、循环及运行时构建工具隔离。

### 6. CLI 令牌对齐
- **单独检查**：`pnpm --filter brutx-vue generate -- --check`
- **规则说明**：校验 CLI `brutalist.css` 与 UI 侧的主题变量、阴影和实用类对齐。

---

## 六、 API 文档生成工具

| 指令 | 说明 | 执行位置 |
| --- | --- | --- |
| `pnpm --filter brutx-ui-vue docs:api` | 按 `typedoc.json` 生成 TypeScript API Markdown 文档 | 根目录 |
| `pnpm --filter brutx-ui-vue docs:api:full` | 运行 TypeDoc，并生成 Vue 组件、Composable、索引与类型汇总 Markdown，输出到 `packages/ui/docs/api` | 根目录 |
| `pnpm --filter brutx-ui-vue docs:api:vue` | 生成 Vue 组件、Composable、索引与类型汇总 Markdown，跳过 TypeDoc | 根目录 |
| `pnpm --filter brutx-ui-vue docs:catalog` | 按公开契约生成组件页面清单，报告成员分类与页面归属冲突 | 根目录 |
| `pnpm --filter brutx-ui-vue docs:catalog:check` | 只读检查组件页面清单内容及公开范围诊断 | 根目录 |
| `pnpm --filter brutx-ui-vue docs:manifest` | 生成组件 API 双语分组数据与页面目录 | 根目录 |
| `pnpm --filter brutx-ui-vue docs:manifest:check` | 只读检查组件 API 双语分组数据与页面目录 | 根目录 |
| `pnpm --filter docs dev` | 生成 API 数据并启动文档站，监听相关源码和配置变化 | 根目录 |
| `pnpm --filter docs test` | 运行文档站双语路由单元测试 | 根目录 |
| `pnpm test:docs:site` | 在临时本地端口预览已有产物，检查服务端渲染和 Chrome 换语言交互 | 根目录 |

`docs:api`、`docs:api:full` 与 `docs:api:vue` 输出供包内阅读的 Markdown 文档。生成器在 `packages/ui/docs/api/.api-docs-ownership.json` 分别登记 Vue 与 TypeDoc 产物。只运行一类生成器时，另一类产物保留。若目标路径已有未登记文件，命令会列出冲突路径并停止。迁移旧输出时，先将整个 `packages/ui/docs/api` 移到其他位置，再运行生成命令，最后将手写文件迁回可用路径。

VitePress 使用的结构化双语 API 数据由 `docs:manifest` 经共享 API collector 独立生成，不由上述 Markdown 命令生成。文档开发参数会传给 VitePress，例如：

```bash
pnpm --filter docs dev -- --host 127.0.0.1 --port 5180
```

运行站点产物回归前，用 `pnpm build:docs` 生成产物。站点测试默认启动本机 Google Chrome，也可设置 `BRUTX_CHROMIUM_EXECUTABLE` 使用现有 Chromium。CI 的站点任务直接验证本次构建产物。

## 七、 生成编排与候选快照

根目录和包级 `build/lint/typecheck` 通过统一 Turbo 图进入包级 `generate`。文档构建另依赖独立的 `brutx-ui-vue#docs:manifest`，不把 API 数据生成并入令牌任务。联合验收使用 `pnpm exec turbo run build:artifact typecheck:source lint:source`，Turbo 图中的 UI/CLI 生成与文档 API 数据任务各执行一次。

源码生成任务 `cache: false`，每次比较完整输出并保留混合文件手写区域。`docs:manifest` 同样关闭缓存；构建缓存只恢复 `dist`，Registry 构建保持 `cache: false`。

| 命令 | 职责 |
| --- | --- |
| `pnpm generate:tokens` | 统一运行 UI/CLI 生成入口 |
| `pnpm --filter brutx-ui-vue generate` | 生成 UI 清单、公开入口、exports 及令牌 |
| `pnpm --filter brutx-vue generate` | 生成 CLI 令牌与模板区域 |
| `pnpm --filter brutx-ui-vue docs:manifest` | 生成组件 API 双语分组数据及页面目录 |
| `pnpm check:generated` | 只读比较 UI、CLI 和组件 API 文档生成结果 |
| `pnpm check:staged-snapshot` | 从 Git index 物化候选快照并检查生成一致性 |
| `pnpm test:tooling` | 当前生成契约、部分暂存隔离、调度归约、消费者工具和 UI 脚本测试 |

`pre-commit` 只校验已暂存快照，不运行工作区生成或自动暂存。失败时显式运行生成命令，审查差异并自行暂存需要提交的内容。候选源码依赖的手写文件也须进入暂存区。
