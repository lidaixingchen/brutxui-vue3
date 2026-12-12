# Brutx UI

`brutx-ui-vue` provides Neo-Brutalist components and styles for Vue 3 projects.

**[中文](./README.md)**

[![npm version](https://img.shields.io/npm/v/brutx-ui-vue.svg?style=flat-square&color=FF6B6B)](https://www.npmjs.com/package/brutx-ui-vue)
[![npm downloads](https://img.shields.io/npm/dm/brutx-ui-vue.svg?style=flat-square)](https://www.npmjs.com/package/brutx-ui-vue)
[![License: MIT](https://img.shields.io/badge/License-MIT-4ECDC4.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0+-FFE66D.svg?style=flat-square)](https://www.typescriptlang.org/)

## Install and render Button

Run this command in a project that uses Vue 3.5+ and Tailwind CSS 4. Button uses a loading icon from `@lucide/vue` and a primitive from `reka-ui`.

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

Import the stylesheet in your application entry point, such as `src/main.ts`.

```ts
import 'brutx-ui-vue/style.css'
```

Import and render Button from its component subpath. The page should display a button with a border and a hard shadow.

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
</script>

<template>
  <Button variant="primary">Get started</Button>
</template>
```

## Choose imports and dependencies

Prefer public component subpaths such as `brutx-ui-vue/button`. Install the dependencies for the features you use. Carousels use `embla-carousel-vue`, form validation uses `vee-validate`, calendars and date pickers use `v-calendar`, and virtual scrolling uses `@tanstack/vue-virtual`.

If Node.js loads the `brutx-ui-vue` root entry directly, as it can when SSR externalizes the package, Node must resolve `@lucide/vue`, `embla-carousel-vue`, and `vee-validate` even if you only use Button. With a bundler, module resolution at the root entry depends on the build configuration. If you see a missing dependency error, check which entry and component require it.

## Next steps

- Browse components and usage examples. [Component catalog](https://lidaixingchen.github.io/brutxui-vue3/en/components/alert) · [Vite installation guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/installation-vite)
- Switch to dark mode or use the Classic, Pastel, Mono, and Warm themes. Set a global locale or provide local translations for a Vue subtree. [Theme guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/theme) · [Internationalization guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/locale)
- Upgrade `brutx-ui-vue` with your package manager, then check your imports and component usage. [Migration guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/migration)
- Use the CLI to install components in your project when you need to customize their source. [CLI guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli)

## Use the AI skill in your project

Clone or download the source from GitHub to get the full `skills/brutxui/` directory, including `SKILL.md` and `references/`. Place the directory in a skill path supported by your assistant and confirm that the tool recognizes `brutxui`. [Skill directory](https://github.com/lidaixingchen/brutxui-vue3/tree/main/skills/brutxui) · [AI integration guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/ai)

## License

Licensed under the [MIT License](../../LICENSE).
