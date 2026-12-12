# 注册表编译器（brutx-registry-vue）

这个私有工作区包将 UI 的 Vue 组件、TypeScript 和关联资源编译为 CLI 可安装的注册表。产物包含符合 shadcn 格式的条目 JSON、`index.json`、`registry-manifest.json` 和 CycloneDX 1.5 SBOM。发布工作流为清单签名。

## 构建与检查

以下命令从仓库根目录执行。

| 任务 | 命令 | 结果 |
| --- | --- | --- |
| 构建本地注册表 | `pnpm --filter brutx-registry-vue build` | 生成 UI 清单后，在 `packages/registry/registry/` 写入已通过快照校验的一批产物 |
| 修改编译器或 UI 源码时持续构建 | `pnpm --filter brutx-registry-vue build:watch` | 先构建一次，再监听源码、配置和关联依赖文件 |
| 核对已有产物与当前源码 | `pnpm --filter brutx-registry-vue validate` | 核对条目、索引、发布元数据和 SBOM，并检查公开入口及文档覆盖 |
| 比较同一输入的两次构建 | `pnpm --filter brutx-registry-vue build:verify` | 在临时目录执行两次构建并比较落盘 JSON |
| 查看编译性能 | `pnpm --filter brutx-registry-vue bench` | 输出 `bench.json`，包括编译条目数、写出文件数和输入未变的条目数 |
| 验证局部变更 | `pnpm --filter brutx-registry-vue test <path>` | 运行匹配的测试 |
| 检查类型和风格 | `pnpm --filter brutx-registry-vue typecheck`、`pnpm --filter brutx-registry-vue lint` | 运行包级检查 |

构建失败时，先定位日志中的源文件或条目。修正后直接重跑构建，监听模式下保存文件即可重试。输入记录用于计算未变输入的数量，每轮仍实际编译并写出产物。[快照切换、校验与恢复](../../docs/architecture/生成与构建机制.md#registry-产物)

## 源码入口

| 需要修改 | 位置 |
| --- | --- |
| 收集传递依赖、重写脚本引用或生成公开组件入口 | [`src/compiler/`](src/compiler/) |
| 写出注册表文件、生成 SBOM、处理签名或切换产物目录 | [`src/emitters/`](src/emitters/) |
| 调整构建入口、性能指标或开发监听 | [`src/runner/`](src/runner/) |
| 调整落盘校验 | [`scripts/validate-registry.ts`](scripts/validate-registry.ts) |

编译器通过共享包的 `FileSystemAdapter` 读取源码。测试可注入 `MemoryFileSystemAdapter` 与公开契约投影。脚本重写按 AST 提供的区间从后向前替换模块说明符，保持改写区间之外的文本。[源码交付契约](../../docs/architecture/分发与公开API契约.md)

正式发布的签名配置与候选验收见[发布架构与原理](../../docs/guides/RELEASE_ARCHITECTURE.md#供应链安全)。
