# AI 技能维护指南

[brutxui](./brutxui/SKILL.md) 供使用 BrutxUI 的 Vue 3 业务项目安装。使用者会复制整个 `brutxui/` 目录。包内示例、相对链接和操作说明应在独立项目中可用。仓库开发约定见 [AGENTS.md](../AGENTS.md)，面向业务项目的安装和试用步骤见 [AI 集成指南](../apps/docs/guide/ai.md)。

## 选择维护位置

| 任务 | 维护位置 |
| --- | --- |
| 调整适用任务、项目识别和阅读路径 | [SKILL.md](./brutxui/SKILL.md) |
| 安装、升级、表单与通知接入 | [接入项目](./brutxui/references/installation.md) |
| 增加组件、区块或任务示例 | [组件分册](./brutxui/references/components/) 或 [区块分册](./brutxui/references/blocks/) |
| 调整上下文、主题或语言用法 | [组合式函数](./brutxui/references/composables.md)、[主题与设计令牌](./brutxui/references/design-tokens.md)、[语言与翻译](./brutxui/references/locale.md) |
| 刷新 npm 入口、CLI 安装名和部件名 | 运行 `pnpm generate:skill` 生成[组件与区块索引](./brutxui/references/components.md) |

主文件只说明如何识别任务、选择资料和验证结果。分册描述当前可用的接口，把需要的依赖、状态、事件和业务回调放在用法旁边。说明限制时写清触发条件、影响和处理办法。迁移步骤放在相应的迁移指南。

## 新增或调整组件

1. 公开契约有变化时，先运行 `pnpm --filter brutx-ui-vue generate`，核对 [npm 导出清单](../packages/ui/exports-manifest.json) 和 [注册表文件清单](../packages/ui/registry-manifest.json)。
2. 在分册中为每个组件组保留一个以 PascalCase 名称开头的二级标题，例如 `## PricingSection`。名称对应安装名或组件元数据的 `docsSlug`。外部原语写出导入来源，业务组合用中文任务标题。
3. 运行 `pnpm generate:skill`。生成器用安装名关联清单、分册标题和[共享元数据](../packages/shared/src/component-metadata.ts)。修改生成内容时，编辑对应输入或[生成脚本](../scripts/docs/skill-index.ts)，再生成并检查差异。
4. 涉及双语站点示例时，把可共用片段放在 [站点示例目录](../apps/docs/.vitepress/examples/)。技能安装后只携带包内文件，保留在业务项目中能直接使用的示例。

## 验证

- `pnpm generate:skill --check` 只读比较索引。`pnpm check:docs` 同时检查链接、标题锚点、示例中的导入、技能 Vue 标签、CLI 路径、配置和令牌名。技能包内部链接指向包内文件。
- UI 构建后运行 `node --import tsx --test scripts/docs/doc-examples.test.mjs`，检查 Vite 默认与自定义路径、配置预览和完整 Vue 示例。`pnpm build:docs` 后运行 `pnpm test:docs:site` 可同时验证站点。提交技能包中的 Markdown 变更时，PR 的站点任务也执行这组回归。
- 将技能目录单独复制到测试项目，按受影响的任务试用。仅指定视觉风格的任务应沿用项目技术栈。接入任务要检查真实路径、可见状态和关键交互。

| 试用任务 | 预期结果 |
| --- | --- |
| npm 登录表单和通知 | 空字段阻止提交，登录成功出现一次通知，失败可再次提交 |
| CLI 定价页 | 根据项目别名找到源码，选择方案时同时取得名称和当前计费周期 |
| 组装对话框 | 根节点与触发器的来源清晰，打开后可用键盘关闭并恢复焦点 |
| 局部主题和语言 | 切换只影响目标区域，重新选择中文时恢复对应文案 |

版本更新时，核对公开入口与目标项目实际安装版本。验收结果和未覆盖的环境写在交付说明中。
