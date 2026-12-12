# BrutxUI 文档中心

在仓库中开发组件、维护文档或交付版本时，按下表查找步骤和验收命令。使用组件库的读者可从[快速开始](../apps/docs/guide/getting-started.md)进入文档站。

## 按任务查找

| 任务 | 阅读入口 |
| :--- | :--- |
| 第一次贡献、提交代码或创建 PR | [贡献指南](../CONTRIBUTING.md)、[提交信息规范](guides/COMMIT_CONVENTION.md) |
| 新增组件、变体或组合式函数 | [组件开发指南](guides/COMPONENT_GUIDE.md)、[视觉系统指南](guides/VISUAL_SYSTEM.md)、[组件文档模板](guides/COMPONENT_DOC_TEMPLATE.md) |
| 修改公开导出、CLI 源码交付或注册表 | [分发与公开 API 契约](architecture/分发与公开API契约.md)、[API 迁移指南](guides/API_MIGRATION.md) |
| 同步令牌、生成文档 API、排查构建与 CI | [生成与构建机制](architecture/生成与构建机制.md)、[命令参考](guides/COMMANDS.md) |
| 准备版本、验收发布或恢复发布 | [发布流程](guides/RELEASE.md)、[发布架构与原理](guides/RELEASE_ARCHITECTURE.md) |
| 编写、检查或归档工程文档 | [文档治理指南](guides/DOC_GOVERNANCE.md) |
| 更新面向业务项目的 BrutxUI 技能包 | [技能维护指南](../skills/README.md) |

## 一、 现行系统架构说明（Architecture）

[架构文档](architecture/)记录工作区依赖、公开接口和构建约定。

| 架构文档 | 核心领域 | 定位说明 |
| :--- | :--- | :--- |
| [项目架构总览.md](architecture/项目架构总览.md) | **项目结构** | 各包职责、依赖关系、开发与发布流程 |
| [分发与公开API契约.md](architecture/分发与公开API契约.md) | **接口契约** | npm 包与 CLI 源码交付、公开接口投影与升级行为 |
| [生成与构建机制.md](architecture/生成与构建机制.md) | **构建管线** | 令牌与 API 数据生成、Turbo 构建、暂存区检查与 CI |

---

## 二、 核心规范与操作手册（Guides）

[规范与操作手册](guides/)记录开发和交付流程。

| 规范文档 | 核心领域 | 定位说明 |
| :--- | :--- | :--- |
| [DOC_GOVERNANCE.md](guides/DOC_GOVERNANCE.md) | **治理规范** | 文档目录、方案状态、元数据、检查与归档步骤 |
| [VISUAL_SYSTEM.md](guides/VISUAL_SYSTEM.md) | **设计系统** | 边框、阴影、颜色、键盘焦点与交互动效 |
| [TAILWIND_V4_MECHANISMS.md](guides/TAILWIND_V4_MECHANISMS.md) | **样式机制** | Tailwind CSS v4 `@theme` 编译、令牌生成、样式依赖与运行时注入 |
| [CVA.md](guides/CVA.md) | **变体体系** | Class Variance Authority、复合变体与类型推导 |
| [COMPONENT_GUIDE.md](guides/COMPONENT_GUIDE.md) | **组件规范** | 组件开发流程、Reka UI 原语、样式变体与无障碍测试 |
| [COMPONENT_DOC_TEMPLATE.md](guides/COMPONENT_DOC_TEMPLATE.md) | **组件文档** | 组件中英文文档的必备章节与检查方法 |
| [API_MIGRATION.md](guides/API_MIGRATION.md) | **公开 API** | npm 入口、选择器辅助函数、源码安装和按钮特效迁移 |
| [COMMANDS.md](guides/COMMANDS.md) | **指令手册** | 按任务选择检查命令、性能基准与构建产物诊断 |
| [RELEASE.md](guides/RELEASE.md) | **发布流程** | 版本准备、本地检查、推送标签和发布后核对 |
| [RELEASE_ARCHITECTURE.md](guides/RELEASE_ARCHITECTURE.md) | **发布架构** | Changesets 版本计划、候选验收、分阶段发布和签名 |
| [COMMIT_CONVENTION.md](guides/COMMIT_CONVENTION.md) | **提交规范** | 约定式提交（Conventional Commits）风格与 Shell 脚本规范 |

---

## 三、 现行活跃方案（Active Plans）

`docs/plans/<领域>/` 收录正在评审（`draft`）或推进实施（`active`）的方案。完成后按文档治理指南归档。

<!-- AUTO_ACTIVE_PLANS_START -->
### CLI 工具链（CLI）
*（暂无进行中的活跃方案）*

### UI 组件体系（UI）
- [首批组件动效改进方案](plans/ui/首批组件动效改进方案.md)（状态：`draft`）  
  *统一 Toast 和 Message 的进出场节奏，让 Counter 连续追随目标值，并增强链接在鼠标与键盘操作时的反馈。*

### 样式与设计系统（Styles）
*（暂无进行中的活跃方案）*

### 全局核心架构（Core）
*（暂无进行中的活跃方案）*
<!-- AUTO_ACTIVE_PLANS_END -->

---

## 四、 历史沉淀归档库（Archive）

[归档区](archive/)按年份和领域保存已完成或被取代的方案。

<!-- AUTO_ARCHIVE_PLANS_START -->
### 2026 年度落地方案（[`docs/archive/2026/`](archive/2026/)）

- **[CLI 领域（16 篇）](archive/2026/cli/)**：CLI组件安装与变更编排引擎重构、CLI代码修改与配置注入深模块重构、CLI注册表深模块客户端演进重构、CLI诊断自愈纯声明式方案与差异预览重构、CLI项目上下文深模块凝聚与辅助函数收敛等。
- **[UI 组件领域（17 篇）](archive/2026/ui/)**：集合选项柠檬黄交互统一改造、图表数据契约与读数交互、组件视觉层级与交互动效改造、单元测试质量提升与覆盖率治理、组件库规范偏离与无障碍深度治理等。
- **[样式与设计系统（6 篇）](archive/2026/styles/)**：跨包令牌编译器下沉与构建拓扑解耦、状态生命周期色彩与组件双轨治理、Tailwind颜色双轨与工具函数单一信源治理、主题系统三套合一与色彩对比度治理、阴影组装化重构等。
- **[核心架构与基建（29 篇）](archive/2026/core/)**：组件API文档展示与生成体系改造、跨平台路径输入与解析一致性修复、文档体系与文档网站协同改造、CI工作流性能优化与去冗余、架构交付契约首批修复等。
<!-- AUTO_ARCHIVE_PLANS_END -->

---

## 五、 报告中心（Reports）

[报告目录](reports/)保留扫描快照、审计结论与技术调研。

- **[周期性扫描快照（scans/）](reports/scans/)**：以日期为前缀的定期自动化扫描与缺陷排查快照（如 `2026-07-*-ui界面bug扫描报告.md`、`根仓库扫描报告.md`、`辅助包bug扫描报告.md`）。
- **[体系化审计与审查（audits/）](reports/audits/)**：技术债审查、性能审计、样式与架构优化机会审查、约定与代码裁决审查、未纳入债清单及 [第三批架构交付契约验收报告](reports/audits/第三批架构交付契约验收报告.md) 等深度审计结论。
- **[技术调研与选型（research/）](reports/research/)**：AST 选型工程资料与实践调研报告，以及[成熟 UI 库选择项交互调研报告](reports/research/2026-10-31-成熟UI库选择项交互调研报告.md)。

---

## 六、 文档治理工具与门禁

检查链接、方案状态和站点文档约定。需要迁移方案时，按[文档治理指南](guides/DOC_GOVERNANCE.md)操作。

```bash
# 运行文档门禁
pnpm check:docs

# 修复可自动定位的相对链接并复测
pnpm check:docs:fix

# 刷新活跃方案和归档索引
pnpm doc:archive --refresh

# 查看方案领域和状态
node scripts/docs/scan-doc-status.mjs --table
```
