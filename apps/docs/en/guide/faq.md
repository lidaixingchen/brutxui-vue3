---
title: FAQ
description: Frequently asked questions and answers about using BrutxUI.
translated: true
---

# FAQ

## Installation & Configuration

### Styles not working after installation?

For the npm package, import the compiled stylesheet in your app entry file.

```ts
// main.ts
import 'brutx-ui-vue/style.css'
```

For CLI-installed source, check that the app imports the global CSS configured by `tailwind.css` in `components.json`. Confirm that Tailwind processes that file and that it loads the BrutxUI tokens. See the [Vite setup guide](./installation-vite).

### Conflicts with Tailwind CSS?

The npm package ships a compiled stylesheet. For CLI-installed source, configure Tailwind CSS v4 in the host project. If a theme or reset changes the result, inspect the component's computed styles and the order of global styles.

---

## Component Usage

### How to customize the theme?

Override CSS variables to customize the theme:

```css
:root {
  --brutal-primary: #ff6b6b;
  --brutal-secondary: #4ecdc4;
  --brutal-border-width: 3px;
  --brutal-shadow-offset-x: 4px;
  --brutal-shadow-offset-y: 4px;
}
```

See the [Theme Customization Guide](/en/guide/theme) for details.

### What theme presets are available?

See the [theme guide](./theme) for the built-in presets and how to apply them globally or to one section. A local preset can be applied directly with its CSS class.

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue'
</script>

<template>
  <div class="theme-pastel">
    <Button>Pastel Style Button</Button>
  </div>
</template>
```

### Do components support internationalization?

Configure the app with the plugin or use `provideLocale` in a parent component to set the language for its descendants. See the [internationalization guide](./locale) for reactive language switching.

```ts
import { provideLocale, en } from 'brutx-ui-vue'

// Provide English to descendants from the root component setup
provideLocale(en)
```

Get the current language in a component:

```ts
import { useLocale } from 'brutx-ui-vue'

const { locale, t } = useLocale()
// t('submitButton.submitting') to get localized text
```

---

## CLI Tools

### `pnpm dlx brutx-vue add` throws an error?

Make sure you are running it in the project root directory and the project has been initialized (`components.json` exists). If not initialized, run:

```bash
pnpm dlx brutx-vue init
```

If the configured registry cannot be reached and your team has an available mirror, pass its address explicitly.

```bash
pnpm dlx brutx-vue add button -r https://your-registry-url
```

### How do I check which components have updates available?

Run `pnpm dlx brutx-vue@latest update --dry-run` to preview outdated components, or use `pnpm dlx brutx-vue@latest diff` for detailed line-level diffs. Then run `pnpm dlx brutx-vue@latest update` to apply updates.

### How do I remove an installed component?

Run `pnpm dlx brutx-vue@latest remove <component>`. Use `--dry-run` to review which registered files will be removed. The CLI can also offer to clean up shared files with no remaining owner or source import.

### My project configuration seems broken. How do I diagnose it?

Run `pnpm dlx brutx-vue@latest doctor` for a report. Use `doctor --category config` to check the project configuration, and edit invalid fields in `components.json`. For issues with an available fix, preview the changes with `doctor --fix --dry-run` before applying them.

---

## Build & Deployment

### Bundle size too large?

Compare the JavaScript and CSS sizes from a production build. Import public subpaths, such as `brutx-ui-vue/button`, when you want to limit which JavaScript modules an import can reach. The stylesheet remains a shared asset. See [performance optimization](./best-practices/performance).

### Missing dependencies when loading the package?

For a Node.js process that loads the npm ESM root directly, make sure `@lucide/vue`, `embla-carousel-vue`, and `vee-validate` can be resolved. The root statically loads modules that use those packages. With a bundler, the dependencies you need depend on the entry point, the components used, and which imports the build retains.

Install feature dependencies where you use them, for example `v-calendar` for Calendar and `@tanstack/vue-virtual` for VirtualScroll. For CLI-installed source, use the dependencies reported by the CLI for the installed components.

### SSR rendering issues?

Check server rendering and browser hydration separately. Start both renders with the same data, locale and theme state. If application code reads `window` or `document`, run that code after mounting. Use your host's client-only boundary for a subtree that needs to render exclusively in the browser.

The library's SSR smoke tests render ScratchCard, Tour, and SketchyChart on the server. Verify hydration and interaction in your own host. For theme setup, see [manual SSR initialization](./theme#manual-initialization-for-ssr).

---

## Other Questions

### How to contribute?

Please read the [Contributing Guide](/en/guide/contributing).

### Where to report bugs?

Submit issues on [GitHub Issues](https://github.com/lidaixingchen/brutxui-vue3/issues). Please include:

1. Steps to reproduce
2. Expected behavior vs actual behavior
3. Environment information (Vue version, browser, operating system)
4. Minimal reproduction link (StackBlitz recommended)
