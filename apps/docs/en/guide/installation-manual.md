---
title: Manual Installation
description: Export component source from a local registry and copy it into a Vue 3 project
---

# Manual Installation

If you need to review and copy individual files, export the component and its shared dependencies into a temporary Vite project, then bring the required files into your target project. This walkthrough uses Button.

## Prepare the target project

Follow the [Vite setup instructions](./installation-vite.md#configure-tailwind) for Tailwind CSS, the global stylesheet, and the `@` alias. This example uses `src/` as the application source directory. Install Button's runtime dependencies:

```bash
pnpm add reka-ui @lucide/vue class-variance-authority clsx tailwind-merge
```

## Export source from a local registry

Open another terminal in a local checkout of the [BrutxUI repository](https://github.com/lidaixingchen/brutxui-vue3) and run these commands. The registry and CLI are built from the same checkout. The `add` command exports Button, its shared source, and its transitive dependencies to the temporary project, with imports rewritten to match the destination layout.

<<< @/.vitepress/examples/installation-manual.sh

## Copy files and load styles

Copy the following from the temporary project's `$stage_dir/source-stage/src/` to your target project's `src/`, preserving relative paths. When a destination file already exists, compare its contents and imports before merging.

| Relative path | Purpose |
| --- | --- |
| `components/ui/button/` | Button, its variants, and the directory entry |
| `components/brutx/shared/` | `cn()`, shared utilities, and composables including locale, glitch effects, and reduced motion support |
| `locales/` | Locale resources and types from Button's `locale-zh-cn` registry dependency |
| `brutx-tokens.css` | Theme tokens and utilities generated during initialization |

If the global entry is `src/style.css`, keep the Tailwind import at the top and add the token import shown below. For another stylesheet entry, adjust the import relative to that file.

```css
@import 'tailwindcss';
@import './brutx-tokens.css';
```

## Verify the component

Render Button in the target project's `src/App.vue`:

<<< @/.vitepress/examples/installation-button-source.vue.txt{vue}

Run `pnpm dev` and check that the button has a primary-colored background, a thick border, and a hard shadow, and can be focused with Tab. Run `pnpm build` to check that component and shared imports resolve. For other components, use the files and dependencies reported by the export to determine what to copy.
