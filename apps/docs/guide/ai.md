---
title: AI 集成
description: 在 Vue 3 业务项目中安装和使用 BrutxUI 技能
---

# AI 集成

BrutxUI 技能帮助编码助手识别项目的接入方式，查找正确的组件、导入路径和用法，并验证实际交互。

## 获取并识别技能

1. 克隆 [BrutxUI 仓库](https://github.com/lidaixingchen/brutxui-vue3) 或下载仓库源码压缩包，从中取得完整的 [`skills/brutxui/` 目录](https://github.com/lidaixingchen/brutxui-vue3/tree/main/skills/brutxui)。保留 `SKILL.md` 和整个 `references/` 子目录。
2. 将整个 `brutxui/` 复制到编码助手在目标项目中读取技能的位置。

   | 工具 | 目标项目中的技能入口 |
   | --- | --- |
   | [Codex](https://learn.chatgpt.com/docs/build-skills) | `.agents/skills/brutxui/SKILL.md` |
   | [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/brutxui/SKILL.md` |

3. 在业务项目根目录启动新会话，检查技能选择器中是否显示 `brutxui`。也可以在 Codex 中显式选择 `$brutxui`，或在 Claude Code 中调用 `/brutxui`。如果工具通过文件上下文接收指令，就把复制后的 `SKILL.md` 提供给助手，并让它按任务读取相关参考。

## 按项目选用导入方式

请助手先检查目标模块的相邻导入、项目依赖和 `components.json`。从技能的 `SKILL.md` 进入 `references/components.md` 查找组件，再按任务打开对应的组件、区块、主题或语言说明。

- **npm 包**从公开入口导入，例如 `import { PricingSection } from 'brutx-ui-vue/pricing-section'`，并确认应用已加载 `brutx-ui-vue/style.css`。
- **CLI 源码**按项目别名和实际文件导入。默认 Vite 项目通过 `pnpm dlx brutx-vue@latest add pricing-section` 安装，组件默认导入路径是 `@/components/ui/pricing-section/PricingSection.vue`。
- 两种方式共存时，沿用目标模块已经采用的方式。

## 试用任务：定价页

在已完成 [CLI 接入](./installation-vite.md#cli) 的项目中显式调用技能，交给助手下面的任务：

> 用 BrutxUI 在当前项目中做一个定价页。先检查项目配置并安装 PricingSection，使用 SaaS 预设，保留月付和年付切换。选择方案后，在页面显示方案名称和当前计费周期。给出你实际运行的验证及结果。

默认 Vite 路径下，可以用以下页面作为验收参考：

<<< @/.vitepress/examples/ai-pricing.vue.txt{vue}

运行 `pnpm dev`，用键盘切换到年付并确认价格更新。再选一个方案，页面应显示该方案名称和 `annually`。切回月付并重新选择后，结果中应显示 `monthly`。组件参数和键盘操作见 [Pricing Section](../blocks/pricing-section.md)。
