# BrutxUI 命令参考

命令默认在仓库根目录运行。按目标选择局部检查。日常开发与提交见[贡献指南](../../CONTRIBUTING.md)，任务约定见 [`AGENTS.md`](../../AGENTS.md)。

## 按任务选择检查

| 要确认的事项 | 命令 | 验收范围 |
| --- | --- | --- |
| 修改的组件或函数 | `pnpm --filter <pkg> test <path>` | 运行匹配的用例 |
| 所属包的 TypeScript 接口 | `pnpm --filter <pkg> typecheck` | 检查类型及任务图中的前置依赖 |
| 静态契约 | `pnpm check:contracts` | 依赖声明、令牌回退值、Tailwind 类名及 UI API 依赖 |
| 文档与技能 | `pnpm check:docs` | 链接、方案状态、指南约定、组件文档双语覆盖与章节、技能索引、示例和仓库命令 |
| 工作树生成物或提交候选的生成物 | `pnpm check:generated` 或 `pnpm check:staged-snapshot` | 分别检查当前工作树和 Git 暂存快照 |
| 包的生产入口和真实安装 | `pnpm --filter brutx-ui-vue test:package` 或 `pnpm test:consumers` | 前者检查工作区生产产物。后者安装候选 tarball 到独立项目 |

文档检查范围见[文档治理指南](DOC_GOVERNANCE.md#五文档检查)。生成、暂存和 CI 的检查区别见[生成与构建机制](../architecture/生成与构建机制.md)。

## 发布准备与消费者验收

标签发布、CI 等待和发布后核对按[发布流程](RELEASE.md)操作。

| 命令 | 职责 |
| --- | --- |
| `pnpm changeset` | 在 PR 中登记受影响的包、版本提升和变更内容 |
| `pnpm release:prepare` | 检查工作区与版本计划，提升版本、更新 CHANGELOG 并提交 |
| `pnpm release:check` 或 `pnpm release` | 运行本地发布检查。GitHub Actions 发布由发行标签触发 |
| `pnpm release:tag` | 为当前 UI 版本创建附注标签。可用 `--dry-run` 预览，补修时按发布流程使用 `--force` |
| `pnpm version-packages` | 底层 Changesets 版本提升入口，由发布准备调用 |
| `pnpm changelog`、`pnpm changelog:dry` | 单独生成或预览根 CHANGELOG |
| `pnpm test:release` | 运行发布脚本、协调器和 provenance 相关测试 |
| `pnpm test:consumers` | 默认运行 U1（UI npm 包）和 C1（CLI 源码安装），使用 `--all` 同时验收 C3（pnpm 工作区子应用） |

消费者可用 `--filter U1` 等参数选定场景。执行 `pnpm test:consumers --parallel --all` 时，U1、C1、C3 共用一次候选包打包，最多并行运行两个子进程。每个场景单独记录结果与证据。

## 性能基准与回归

### 运行基准测试

| 指令 | 说明 | 执行位置 |
| --- | --- | --- |
| `pnpm bench` | Turbo 并行运行所有子包基准测试（Node 环境） | 根目录 |
| `pnpm --filter brutx-ui-vue bench:json bench.json` | 导出 UI 组件基准测试结果为 JSON（用于基准对齐） | 根目录 |
| `pnpm --filter brutx-registry-vue bench` | 压测 Registry 生成引擎构建耗时 | 根目录 |

### 测量生产消费者的构建与浏览器资源

先完成构建并打包候选 UI，使用固定的消费者依赖锁文件运行：

```bash
pnpm exec tsx packages/ui/perf/cost-runner.ts --artifact <UI-tarball> --output <结果目录> --assert-resources
```

结果包含 JS/CSS 的 raw、gzip、Brotli 字节，静态与动态依赖闭包，以及真实 Chromium 的生命周期资源和 p50/p95。`BRUTX_CHROMIUM_EXECUTABLE` 可指定浏览器路径。计时保留全部测量样本并作为报告项；字节预算由 `size` 校验，资源数量由 `--assert-resources` 校验。聚合样式成本单独统计。

U1/C1/C3 可通过 `--artifacts <候选目录或 manifest>` 复用同一次构建与打包的候选产物。消费者锁模板位于 `packages/cli/scripts/fixtures/consumers/`，成本锁模板位于 `packages/ui/perf/fixtures/`。冻结安装前会对照候选压缩包内的依赖声明，并在场景的安装锁文件中填入候选包的实际版本和产物摘要。候选包只变更自身版本时可继续使用同一份模板，第三方依赖沿用各场景的锁定版本。候选包的依赖声明变化后，设置 `BRUTX_UPDATE_CONSUMER_LOCKS=1` 运行对应命令并审查锁文件差异。使用 `pnpm test:consumers --all --artifacts <候选目录>` 可在同一轮刷新 U1、C1 和 C3，C1 和 C3 使用同一份 CLI 候选包及各自的锁定版本。UI 成本场景通过上方的成本命令刷新。

### 对比主分支与 PR 基准

在 CI 或本地对比两个版本的性能基准（通常为 main 分支 baseline 与 PR 分支）：

```bash
node scripts/bench-diff.mjs <main-bench.json> <pr-bench.json>
```

变化幅度低于 5% 归为测量噪声。下降至少 5% 标记为疑似回归，上升至少 5% 标记为改善。计时变化用于报告。结果文件缺失、损坏或两份结果的测试项不一致时，工作流失败。PR 基线使用对应的 base SHA。

## 包体积与产物诊断

检查工作区产物前，运行 `pnpm --filter brutx-ui-vue build:artifact`。候选包消费者场景会根据参数自行构建或使用传入的 tarball。

| 指令 | 说明 | 执行位置 |
| --- | --- | --- |
| `pnpm --filter brutx-ui-vue size` | 输出完整 ESM、Button 按需入口与 CSS 体积，仅按需入口检查硬预算 | 根目录 |
| `pnpm --filter brutx-ui-vue size:why` | 打开可视化打包分析器，定位体积增长的具体模块与依赖 | 根目录 |
| `pnpm --filter brutx-ui-vue check:isolation` | 核对构建依赖是否按约定外部化 | 根目录 |
| `pnpm --filter brutx-ui-vue test:package` | 检查工作区生产产物的公开入口解析与加载 | 根目录 |
| `pnpm test:consumers --filter U1` | 安装候选 UI tarball，核对公开入口、声明映射所指源码与坐标，并运行消费端类型检查和构建 | 根目录 |

## 读取检查结果与单项排查

### 查看门禁输出

成功时，`pnpm check:contracts` 和 `pnpm check:docs` 输出摘要。失败时可加 `-v` 查看各项输出，或加 `--json` 读取 `success`、`partial_success`、`error` 状态。JSON 的 `control.suggested_actions` 提供修复入口，`effect` 记录是否修改文件。[门禁调度实现](../../scripts/lib/guard-runner.mjs)

### 单独运行一项检查

| 检查 | 命令 | 失败后核对 |
| --- | --- | --- |
| 依赖声明 | `pnpm check:deps` 或 `node scripts/scan-phantom-deps.mjs` | 引用所在包是否在自身 `package.json` 声明依赖 |
| 设计令牌回退值 | `pnpm --filter brutx-ui-vue audit:fallback` | 可用 `pnpm --filter brutx-ui-vue audit:fallback:fix` 补全回退值并审查差异 |
| 已废弃工具类 | `pnpm --filter brutx-ui-vue check:deprecated` | 替换报告中的旧类名 |
| Tailwind 类名 | `pnpm --filter brutx-ui-vue check:class-literals` | 检查动态选择的类名是否以完整字面量出现在源码中 |
| 公开入口生成 | `pnpm --filter brutx-ui-vue generate -- --check` | 检查 `api-contract.ts`、真实源码符号与生成入口 |
| API 依赖图 | `pnpm check:api-dependencies` | 检查模块归属、解析、依赖方向、循环及运行时构建工具隔离 |
| CLI 令牌 | `pnpm --filter brutx-vue generate -- --check` | 检查 `brutalist.css` 与 CLI 模板中的生成块 |

可用 `node --test scripts/lib/guard-runner.test.mjs` 验证门禁调度本身。

## API 文档生成工具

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
| `pnpm test:docs:site` | 在站点构建后检查指南链接与锚点、服务端渲染、语言切换、CLI 初始化预览和完整 BrutxUI 示例的模板类型 | 根目录 |
| `node --import tsx --test scripts/docs/doc-examples.test.mjs` | 在 UI 构建后单独运行示例、配置和技能索引回归测试 | 根目录 |

`docs:api`、`docs:api:full` 与 `docs:api:vue` 输出供包内阅读的 Markdown 文档。生成器在 `packages/ui/docs/api/.api-docs-ownership.json` 分别登记 Vue 与 TypeDoc 产物。只运行一类生成器时，另一类产物保留。若目标路径已有未登记文件，命令会列出冲突路径并停止。迁移旧输出时，先将整个 `packages/ui/docs/api` 移到其他位置，再运行生成命令，最后将手写文件迁回可用路径。

VitePress 使用的结构化双语 API 数据由 `docs:manifest` 经共享 API collector 独立生成，不由上述 Markdown 命令生成。文档开发参数会传给 VitePress，例如：

```bash
pnpm --filter docs dev -- --host 127.0.0.1 --port 5180
```

运行站点产物回归前，用 `pnpm build:docs` 生成产物。站点测试默认启动本机 Google Chrome，也可设置 `BRUTX_CHROMIUM_EXECUTABLE` 使用现有 Chromium。CI 的站点任务直接验证本次构建产物。

## 生成与候选快照

构建、类型与 lint 的联合验收可运行 `pnpm exec turbo run build:artifact typecheck:source lint:source`。任务依赖与缓存见[生成与构建机制](../architecture/生成与构建机制.md)。

| 命令 | 职责 |
| --- | --- |
| `pnpm generate:tokens` | 统一运行 UI/CLI 生成入口 |
| `pnpm generate:skill` | 从公开导出、注册表、组件元数据和技能分册生成组件索引。加 `--check` 只读比较 |
| `pnpm --filter brutx-ui-vue generate` | 生成 UI 清单、公开入口、exports 及令牌 |
| `pnpm --filter brutx-vue generate` | 生成 CLI 令牌与模板区域 |
| `pnpm --filter brutx-ui-vue docs:manifest` | 生成组件 API 双语分组数据及页面目录 |
| `pnpm check:generated` | 只读比较 UI、CLI 和组件 API 文档生成结果 |
| `pnpm check:staged-snapshot` | 从 Git index 物化候选快照并检查生成一致性 |
| `pnpm test:tooling` | 当前生成契约、部分暂存隔离、调度归约、消费者工具和 UI 脚本测试 |

`pre-commit` 只校验已暂存快照，不运行工作区生成或自动暂存。失败时显式运行生成命令，审查差异并自行暂存需要提交的内容。候选源码依赖的手写文件也须进入暂存区。
