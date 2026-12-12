# 提交信息规范

本项目遵循 [Conventional Commits](https://www.conventionalcommits.org/) 规范。提交前检查暂存区，仅纳入本次任务涉及的变更。

## Shell 提交注意事项

> [!NOTE]
> **多行提交信息的跨 Shell 语法差异**
> - **Git Bash / POSIX sh**：`@'...'@` 不是 here-string 语法，会被当作普通字符串。多行 commit message 应直接用普通引号包裹换行。
> - **PowerShell**：`@'...'@` 单引号 here-string 语法要求结束标记 `'@` 必须独占一行且**严格位于行首（列 0）**，前面不能有任何空格。

## 提交前归档已完成的方案

涉及 `docs/plans/` 下的完工方案时，提交前必须按 [文档治理指南](DOC_GOVERNANCE.md) 第六节归档并校验。仅归档方案可用 `docs: 归档主题改造方案`，随功能实现一并归档可用 `feat(ui): 实现主题切换并归档方案`。

## 格式模板

```
<type>(<scope>): <简短描述>

<详细描述（可选）>
```

## 格式规则

### 标题行（必填）

- `type` 必填，使用下表中的小写英文类型。
- `scope` 可选，使用小写英文标注影响范围。
- 描述使用中文，最多 50 个 Unicode 码点。整个标题行最多 100 个字符。
- 格式：`type(scope): 描述` 或 `type: 描述`

### 正文（可选但推荐）

- 简单提交（如 typo 修复）可省略正文
- 复杂修改必须在正文中用中文写明问题原因和处理方式。
- **Breaking Change 标注**：若属破坏性变更，正文首行写 `BREAKING CHANGE: <影响与迁移说明>`（见「Breaking Change 标注」章节）

## Type 类型

| type | 用途 | 示例场景 |
|------|------|----------|
| `feat` | 新功能 | 新增组件、新增 props |
| `fix` | 修复 bug | 修复测试失败、修复样式问题 |
| `refactor` | 重构（不改变功能） | 代码结构调整、重命名 |
| `docs` | 文档变更 | 更新 README、组件文档 |
| `style` | 格式调整（不影响逻辑） | 代码格式化、空格调整 |
| `test` | 测试相关 | 新增测试、修复测试 |
| `chore` | 构建/工具/依赖 | 升级依赖、配置变更 |
| `perf` | 性能优化 | 减少渲染开销、优化计算 |
| `ci` | CI/CD 配置 | GitHub Actions 变更 |
| `build` | 构建系统变更 | Vite 配置、打包优化 |
| `revert` | 回滚提交 | 回滚某个功能 |

## Scope 范围（可选）

| scope | 含义 |
|-------|------|
| `ui` | 核心 UI 组件库 |
| `cli` | CLI 工具 |
| `docs` | 文档网站 |
| `registry` | 注册表构建 |
| `shared` | 共享基础库 |
| `deps` | 依赖变更 |
| `theme` | 主题及令牌变更 |

> [!TIP]
> 推荐在必要时使用具体的子 Scope 来精确标识受影响的组件或模块，例如 `ui/toast`、`cli/add`。

## Breaking Change 标注

破坏性变更（移除/改名 prop、更改默认行为、组件合并或删除、token 重命名）必须显式标注，二选一：

1. **标题行 `!`**（推荐）：`feat(ui)!: 移除 xxx prop`
2. **正文首行**：`BREAKING CHANGE: <影响与迁移说明>`

`generate-changelog.mjs` 识别标题里的 `!` 或独立行起始的 `BREAKING CHANGE:`（兼容 `BREAKING-CHANGE:`），将变更归入根 CHANGELOG 置顶的 `⚠️ Breaking Changes` 段。简述写在 `BREAKING CHANGE:` 所在段落，需要发布的多段迁移说明写在普通正文之后，以单独一行 `Migration:` 开始。位置及格式见[迁移文档规范](RELEASE_ARCHITECTURE.md#breaking-change-迁移文档规范)。

## 兜底验证

提交时，`.husky/commit-msg` 调用 commitlint 检查类型、大小写、必填字段和长度。规则见 [commitlint 配置](../../commitlint.config.mjs)。

自检命令：

```bash
pnpm exec commitlint --edit <提交信息文件>
printf '%s\n' 'fix(ui): 修复按钮焦点环' | pnpm exec commitlint
printf '%s\n' 'docs: 补充贡献指南的本地开发环境说明工作区依赖安装步骤组件脚手架用法按改动选择的检查命令以及提交拉取请求时需要填写的验证记录' | pnpm exec commitlint
```

第一条管道示例通过。第二条的描述超过 50 个码点，触发 `description-max-length` 并退出 1。
