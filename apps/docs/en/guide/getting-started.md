---
title: Getting Started
description: Choose an installation method and render your first BrutxUI button in Vue 3
---

# Getting Started

BrutxUI is a neo-brutalist component library for Vue 3. Choose one installation method to render your first button in a Vite + Vue 3 app.

## Install the npm package {#npm}

Choose this option if you want your package manager to handle component versions. Run this in your project root:

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

Import the component stylesheet in `src/main.ts`:

<<< @/.vitepress/examples/installation-modes.ts

Use this component in `src/App.vue`:

<<< @/.vitepress/examples/installation-button-npm.vue

## Install source with the CLI {#cli}

Choose this option if your team needs to edit component source in your project. Follow the [Vite setup instructions](./installation-vite.md#configure-tailwind) for Tailwind CSS and the `@` alias, then run these commands in your project root:

```bash
pnpm dlx brutx-vue@latest init --yes
pnpm dlx brutx-vue@latest add button --yes
```

Use this component in `src/App.vue`:

<<< @/.vitepress/examples/installation-button-source.vue.txt{vue}

## Verify styles and interaction

Run `pnpm dev` and open the URL printed in the terminal. The “Hello BrutxUI” button should have a primary-colored background, a thick border, and a hard shadow. Press Tab to see its focus ring, then press and hold the button with your pointer to see its shadow retract.

## Next steps

- For a fresh project or help finding the stylesheet entry, follow the [Vite installation guide](./installation-vite.md).
- To bring selected files into your project by hand, follow [Manual Installation](./installation-manual.md).
- Browse [components](../components/alert.md), [themes and tokens](./theme.md), and [internationalization](./locale.md).
- To set up a coding assistant in your app, follow [AI Integration](./ai.md).
