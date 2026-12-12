# 文档治理指南

## 一、目录与内容职责

| 位置 | 内容与维护方式 |
| --- | --- |
| [`docs/index.md`](../index.md) | 维护任务导航。活跃方案与归档区由归档工具生成 |
| [`docs/README-en.md`](../README-en.md) | 根 README 的英文版本，同步维护章节与核心说明 |
| `docs/architecture/` | 现行架构、分发契约与构建机制，随实现更新 |
| `docs/guides/` | 开发约定、操作步骤和验收方法，随流程更新 |
| `docs/plans/<领域>/` | 草案与正在实施的方案 |
| `docs/reports/` | 扫描快照（`scans`）、审计报告（`audits`）与技术调研（`research`） |
| `docs/archive/YYYY/<领域>/` | 已完成或被替代的方案，保留结项时的背景与结论 |

文档站的组件页按 [组件文档模板](COMPONENT_DOC_TEMPLATE.md) 编写。面向使用者的技能资料按 [技能维护指南](../../skills/README.md) 维护。

## 二、方案状态

- `draft` 表示草拟或评审中，留在 `docs/plans/`。
- `active` 表示已定稿且仍有实施任务，留在 `docs/plans/`。每个主题只保留一份 `active` 方案。
- `done` 表示已落地待归档。完成验收后，提交前执行归档。
- `archived` 表示已归档。方案完成或由新版本接管时，移入 `docs/archive/`。

## 三、方案元数据

方案通过 YAML Frontmatter 记录状态，索引从方案文件生成。

```yaml
---
方案类型: 功能设计
状态: draft
日期: YYYY-MM-DD
关联文档:
  - ../../guides/COMPONENT_GUIDE.md
---
```

`方案类型`、`状态` 和 `日期` 必填。`日期` 使用最初立项或提出的日期。`关联文档` 使用相对路径，`修订记录` 可记录重大修订或结项。`完工日期` 由归档命令写入。

## 四、文件名与链接

- 方案使用中文主题名，命名为 `<主题>方案.md` 或 `<主题>设计.md`。多版方案用 `-v{n}` 后缀。按 `cli`、`ui`、`styles` 或 `core` 存入对应领域目录，归档目录沿用该领域。
- 扫描报告使用 `YYYY-MM-DD-<主题>报告.md`，结论型审计报告使用 `<主题>报告.md`。
- 架构文档使用中文文件名，维护指南使用大写英文和下划线。
- 仓库内 Markdown 文档使用相对链接。移动文件时同时检查迁出位置、目标位置和受影响的引用。

## 五、文档检查

`pnpm check:docs` 检查方案元数据、指南约定、双语组件文档覆盖、章节结构和指定文档中的仓库命令，还会检查以下内容。

- **链接**覆盖 `docs/`、`skills/`、根目录的 `AGENTS.md`、`README.md`、`CONTRIBUTING.md` 和各包的中英文 README。技能包内失效的标题锚点和跨出技能目录的相对链接会使检查失败。其他文档的锚点问题和历史源码引用以提示形式报告。
- **示例**按公开清单检查项目入口、使用指南和技能包中代码块的静态导入，对照注册表检查默认目录的 Vue 文件导入。中英文指南引用相同的示例文件和命名区段。检查完整 Vue 示例的模板标签来源，并核对技能片段中的双向绑定。完整的 CLI 配置交由 CLI 读取，技能与主题指南中的基础令牌名按共享定义核对。
- **技能索引**由组件清单与分册标题生成。按[技能维护指南](../../skills/README.md)更新输入后运行 `pnpm generate:skill`，将生成结果一同提交。

站点构建后运行 `pnpm test:docs:site`，验证指南中的站内链接与标题、语言切换、CLI 初始化预览和Skill 中的完整 Vue 示例和指南、README 中直接接入 BrutxUI 的完整示例的模板类型。交互、样式和业务回调在对应项目中验证。

```bash
pnpm check:docs
pnpm check:docs --verbose
pnpm check:docs --fix
node scripts/docs/check-doc-links.mjs check
node scripts/docs/scan-doc-status.mjs --check
node scripts/docs/scan-doc-status.mjs --table
```

`--verbose` 展开检查详情。`--fix` 会尝试修复链接，执行后检查产生的差异。

## 六、方案归档

方案验收后，在提交前从根目录运行：

```bash
pnpm doc:archive docs/plans/<domain>/<name>.md
```

可加 `--dry-run` 查看拟变更。省略路径时，工具批量处理 `docs/plans/` 中状态为 `done` 的方案。

归档命令把方案移到 `docs/archive/YYYY/<领域>/`，将状态设为 `archived`，写入当天的完工日期并保留立项日期。目录年份取已有完工日期的年份，缺省时取当前年份。工具重算方案内的相对链接和关联文档路径，更新 `docs/` 内指向旧路径的 Markdown 链接，重建 `docs/index.md` 的活跃与归档区，并尝试暂存受影响的文件。

运行后检查新旧文件位置、元数据和索引差异。用 `git status --short` 与 `git diff --cached` 核对暂存内容，检查 `docs/` 以外引用旧路径的位置，再运行 `pnpm doc:archive --check` 和 `pnpm check:docs`。同时按 [仓库开发约定](../../AGENTS.md) 完成适用于本次实现的检查。
