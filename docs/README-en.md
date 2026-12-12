<div align="center">
  <img src="../apps/docs/public/favicon.svg" alt="Brutx Logo" width="120" height="120" />

  # BrutxUI

  **A Neo-Brutalist component library for Vue 3 + Tailwind CSS.**

  Bold borders, hard shadows, and CSS theme tokens. Import components from npm or use the CLI to install their source code.

  English · [中文](../README.md)

  ### Component Library (`brutx-ui-vue`)
  [![npm version](https://img.shields.io/npm/v/brutx-ui-vue.svg?style=flat-square&color=FF6B6B)](https://www.npmjs.com/package/brutx-ui-vue)
  [![npm downloads](https://img.shields.io/npm/dm/brutx-ui-vue.svg?style=flat-square&color=4ECDC4)](https://www.npmjs.com/package/brutx-ui-vue)

  ### CLI Tool (`brutx-vue`)
  [![npm version](https://img.shields.io/npm/v/brutx-vue.svg?style=flat-square&color=FFE66D)](https://www.npmjs.com/package/brutx-vue)
  [![npm downloads](https://img.shields.io/npm/dm/brutx-vue.svg?style=flat-square&color=4ECDC4)](https://www.npmjs.com/package/brutx-vue)

  ### Repository Development Environment
  [![License: MIT](https://img.shields.io/badge/License-MIT-4ECDC4.svg?style=flat-square)](https://opensource.org/licenses/MIT)
  [![TypeScript](https://img.shields.io/badge/TypeScript-6.0+-FFE66D.svg?style=flat-square)](https://www.typescriptlang.org/)
  [![Vue 3](https://img.shields.io/badge/Vue_3-3.5+-4FC08D.svg?style=flat-square&logo=vuedotjs&logoColor=white)](https://vuejs.org/)
  [![Vite](https://img.shields.io/badge/Vite-8+-646CFF.svg?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
  [![Node.js](https://img.shields.io/badge/Node.js-22.13%2B%20%7C%2024%20%7C%2026%2B-339933.svg?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
  [![pnpm](https://img.shields.io/badge/pnpm-11+-F69220.svg?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)


  <br />

  [Docs & Preview](https://lidaixingchen.github.io/brutxui-vue3/) · [npm Components](https://www.npmjs.com/package/brutx-ui-vue) · [npm CLI](https://www.npmjs.com/package/brutx-vue) · [Report Issues](https://github.com/lidaixingchen/brutxui-vue3/issues)
</div>

## Get started

In a Vue 3.5+ project with Tailwind CSS 4, choose how you want to maintain your components.

### Install the npm package

Keep components as a dependency and upgrade them with your package manager. Install the dependencies needed for the Button example.

```bash
pnpm add brutx-ui-vue @lucide/vue reka-ui
```

Add `import 'brutx-ui-vue/style.css'` to the application entry point, such as `src/main.ts`, then render a button.

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
</script>

<template>
  <Button variant="primary">Get started</Button>
</template>
```

Upgrade with `pnpm up brutx-ui-vue --latest` and check the migration guide for changes to imports and component usage. [UI package and dependencies](../packages/ui/README-en.md) · [Migration guide](../apps/docs/en/guide/migration.md)

### Install source code with the CLI

Commit component source to your project so you can edit its implementation directly. Run these commands from the root of a Vue project configured for Tailwind CSS.

```bash
pnpm dlx brutx-vue@latest init
pnpm dlx brutx-vue@latest add button
```

With the default Vite configuration, use a default import from `@/components/ui/button/Button.vue` and render it with the template above. For custom paths, check `components.json` and the generated files.

Start an upgrade with `pnpm dlx brutx-vue@latest update button --dry-run`. Review the preview, then run the command without `--dry-run`. The CLI merges local edits with upstream changes file by file. Review the resulting diff and resolve any conflicts. [Vite installation guide](../apps/docs/en/guide/installation-vite.md) · [CLI guide](../apps/docs/en/guide/cli.md)

## Themes and languages

Use CSS custom properties to adjust borders, corners, and shadows. Load your overrides after the BrutxUI stylesheet.

```css
:root {
  --brutal-border-width: 2px;
  --brutal-radius: 4px;
  --brutal-shadow-offset-x: 3px;
  --brutal-shadow-offset-y: 3px;
}
```

BrutxUI includes Classic, Pastel, Mono, and Warm themes and ships with Chinese (`zh-CN`, the default) and English (`en`) locales. [Theme guide](../apps/docs/en/guide/theme.md) · [Theme Playground](https://lidaixingchen.github.io/brutxui-vue3/en/guide/theme-playground) · [Internationalization guide](../apps/docs/en/guide/locale.md)

## Use the AI skill in your project

Clone the repository or download its source to get the full [`skills/brutxui/` directory](../skills/brutxui/), including `SKILL.md` and `references/`. Place the directory in the project skill path or another location supported by your coding assistant. Once your tool recognizes `brutxui`, ask it to use Button or build a login form based on how your project installs BrutxUI. [AI integration guide](../apps/docs/en/guide/ai.md)

## Contributing and development

See the [contribution guide](../CONTRIBUTING.md) for local setup, testing, and submitting changes.

## Acknowledgements

This project builds on [BrutxUI](https://github.com/dev-snake/brutxui), the original Neo-Brutalist project by [dev-snake](https://github.com/dev-snake).

## License

BrutxUI is released under the [MIT License](../LICENSE).
