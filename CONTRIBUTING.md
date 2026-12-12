# 贡献指南

## 1. 准备开发环境

安装 Git，并使用 [根目录 `package.json`](package.json) 中 `engines.node` 支持的 Node.js 版本及 `packageManager` 指定的 pnpm 版本。仓库使用 pnpm 管理工作区。

```bash
git clone https://github.com/lidaixingchen/brutxui-vue3.git
cd brutxui-vue3
pnpm install
```

从 [仓库开发约定](AGENTS.md) 查找与你的改动对应的指南。新增组件使用 [组件开发指南](docs/guides/COMPONENT_GUIDE.md) 的脚手架与同步流程。修改 CLI 可在 [完整指令参考手册](docs/guides/COMMANDS.md) 查找构建和本地测试命令。

## 2. 验证改动

开发时按改动选择局部检查。

| 改动 | 检查命令 |
| --- | --- |
| 业务逻辑 | `pnpm --filter <pkg> test <相对测试文件路径>`、`pnpm exec eslint <file> --fix` |
| 类型接口或跨包导出 | `pnpm --filter <pkg> typecheck` |
| 样式、令牌、公开导出或依赖 | `pnpm check:contracts` |
| 文档或技能 | `pnpm check:docs` |

涉及视觉变化时，按 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md) 核对视觉基线。需要运行本地发布检查时，`pnpm release` 是 `pnpm release:check` 的别名。版本发布由维护者按 [发布流程](docs/guides/RELEASE.md) 执行。

## 3. 提交 PR

1. 涉及可发布包的语义化变更时，按 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md) 运行 `pnpm changeset`，将变更声明与改动一起提交。
2. 按 [提交信息规范](docs/guides/COMMIT_CONVENTION.md) 编写提交信息，例如 `docs: 更新贡献指南`。
3. 用 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md) 说明改动和验证结果。

报告问题时，请在 [GitHub Issues](https://github.com/lidaixingchen/brutxui-vue3/issues) 提供复现步骤或最小复现项目。
