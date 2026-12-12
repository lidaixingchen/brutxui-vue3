---
title: Installation (Vite)
description: Install BrutxUI in Vite and Vue 3 using the npm package or CLI source
---

# Installation (Vite)

Use the npm package for prebuilt components and package manager upgrades. Use the CLI to bring component source into your project and manage changes with the [CLI update commands](./cli.md).

## Prepare a Vue project

Use Vue 3.5 or newer and a Node.js version supported by your version of Vite. The `brutx-vue` CLI declares Node.js 22 as its minimum. Use Node.js 24 or a 22.x release from 22.13 onward.

If you are starting from an empty directory, scaffold a Vue and TypeScript project and install its dependencies:

```bash
pnpm create vite my-app --template vue-ts --no-interactive
cd my-app
pnpm install
```

## Use the npm package {#npm}

Install the component library and the icon dependency used by Button:

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

Import the precompiled component stylesheet in `src/main.ts`:

<<< @/.vitepress/examples/installation-modes.ts

Use the public Button subpath in `src/App.vue`:

<<< @/.vitepress/examples/installation-button-npm.vue

Add dependencies as you adopt features. For example, Carousel uses `embla-carousel-vue` and Form uses `vee-validate`. When loaded directly in Node.js, the `brutx-ui-vue` root entry resolves `@lucide/vue`, `embla-carousel-vue`, and `vee-validate`. When importing a component subpath, install the dependencies required by that component.

## Use CLI source {#cli}

### Configure Tailwind CSS and aliases {#configure-tailwind}

Install Tailwind CSS 4 and the Vite plugin:

```bash
pnpm add -D tailwindcss @tailwindcss/vite
```

In `vite.config.ts`, keep your existing settings, add the Tailwind plugin, and map `@` to `src/`:

<<< @/.vitepress/examples/installation-vite.config.ts.txt{ts}

Add the same mapping to the TypeScript configuration for your app. Vite's Vue + TypeScript template uses `tsconfig.app.json`. Merge the following into the existing `compilerOptions`:

```json
{
    "paths": {
        "@/*": ["./src/*"]
    }
}
```

Add `@import 'tailwindcss';` at the top of your global stylesheet and load that stylesheet from `src/main.ts`. The Vite template loads `src/style.css` by default.

### Initialize and add Button {#install-button}

```bash
pnpm dlx brutx-vue@latest init --yes
pnpm dlx brutx-vue@latest add button --yes
```

For a default Vite project, `init --yes` creates `components.json`, writes the tokens to `src/brutx-tokens.css`, imports them from the global stylesheet, and installs the base dependencies. The default `sharedBase` is `@/components/brutx/shared`, so the shared utility is written to `src/components/brutx/shared/utils.ts`. The default `aliases.utils` setting is `@/lib/utils`. With an existing configuration or custom aliases, check `sharedBase`, `tailwind.css`, and the actual installed paths.

`add button` installs Button, its shared source, and its locale files. The default component file is `src/components/ui/button/Button.vue`:

<<< @/.vitepress/examples/installation-button-source.vue.txt{vue}

## Verify the installation {#verify}

Run `pnpm dev` and open the URL printed in the terminal. In the default theme, the button has a primary-colored background, a thick border, and a hard shadow that retracts while you hold down the pointer on the button. If you see plain text or browser-default button styles, check that the application entry loads the stylesheet for your chosen installation method. For the CLI path, confirm that the stylesheet imports both Tailwind CSS and the BrutxUI tokens.

Next, see the [CLI commands](./cli.md), [themes and tokens](./theme.md), and [internationalization](./locale.md).
