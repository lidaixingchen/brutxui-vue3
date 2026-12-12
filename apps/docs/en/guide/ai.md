---
title: AI Integration
description: Install and use the BrutxUI skill in a Vue 3 application
---

# AI Integration

The BrutxUI skill helps coding assistants identify your installation method, find the right components and imports, and verify interactions in your app.

## Get and discover the skill

1. Clone the [BrutxUI repository](https://github.com/lidaixingchen/brutxui-vue3) or download its source archive. Take the entire [`skills/brutxui/` directory](https://github.com/lidaixingchen/brutxui-vue3/tree/main/skills/brutxui), including `SKILL.md` and the full `references/` directory.
2. Copy the entire `brutxui/` directory to the location where your assistant reads project skills.

   | Tool | Skill entry in the target project |
   | --- | --- |
   | [Codex](https://learn.chatgpt.com/docs/build-skills) | `.agents/skills/brutxui/SKILL.md` |
   | [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/brutxui/SKILL.md` |

3. Start a new session from your application root and check whether `brutxui` appears in the skill picker. You can explicitly select `$brutxui` in Codex or invoke `/brutxui` in Claude Code. If your tool accepts file context, give it the copied `SKILL.md` and ask it to open the references relevant to the task.

## Match the project's imports

Ask the assistant to start with nearby imports in the target module, project dependencies, and `components.json`. Start at `SKILL.md`, use `references/components.md` to find the component, and open the component, block, theme, or locale references needed for the task.

- **npm package** uses a public export, such as `import { PricingSection } from 'brutx-ui-vue/pricing-section'`. Make sure the app loads `brutx-ui-vue/style.css`.
- **CLI source** follows the project aliases and installed paths. In a default Vite project, run `pnpm dlx brutx-vue@latest add pricing-section` and default-import the component from `@/components/ui/pricing-section/PricingSection.vue`.
- If the project uses both, follow the convention in the module you are changing.

## Try it on a pricing page

In a project that already uses the [CLI setup](./installation-vite.md#cli), explicitly invoke the skill and give the assistant this task:

> Build a pricing page using BrutxUI in this project. Check the project's configuration, install PricingSection, and use the SaaS preset with a monthly and annual billing switch. After the user chooses a plan, display the plan name and the current billing period on the page. Report what you ran to verify the implementation and what happened.

With the default Vite paths, this page provides a reference implementation:

<<< @/.vitepress/examples/ai-pricing.vue.txt{vue}

Run `pnpm dev`, use the keyboard to switch to annual billing, and confirm that the prices update. Select a plan and check that the page shows the plan name and `annually`. Switch back to monthly and select a plan again. The result should now show `monthly`. See [Pricing Section](../blocks/pricing-section.md) for component options and keyboard controls.
