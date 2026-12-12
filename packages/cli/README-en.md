# brutx-vue

Install BrutxUI component source in a Vue 3 project. Commit and maintain that source with the rest of your project.

**[中文](./README.md)**

## Initialize and add Button

Node.js 24 is recommended. If you use Node.js 22, use 22.13 or a newer 22.x release. Run these commands from the root of a Vue project configured for Tailwind CSS.

```bash
pnpm dlx brutx-vue@latest init
pnpm dlx brutx-vue@latest add button
```

`init` generates `components.json`, writes the style tokens, and installs the base dependencies. `add` writes the source for Button and the files it depends on. With the default Vite configuration, use this example on a page and make sure the application loads the global CSS configured during initialization.

```vue
<script setup lang="ts">
import Button from '@/components/ui/button/Button.vue'
</script>

<template>
  <Button variant="primary">Get started</Button>
</template>
```

To add the CLI as a development dependency, run `pnpm add -D brutx-vue` and use `pnpm exec brutx-vue <command>`. To start a new project, run `pnpm dlx brutx-vue@latest create my-app`. See how to preview initialization and how workspaces determine file and dependency destinations. [CLI guide](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli)

## Preview updates and recover partial installs

```bash
pnpm dlx brutx-vue@latest update button --dry-run
pnpm dlx brutx-vue@latest update button
```

Review the preview before applying the update. The CLI uses a three-way merge for each file. Review the diff in version control and resolve conflict markers or restore files where needed. Tracked files deleted locally remain missing by default. Use `--across-versions` to switch a pinned component to a different version.

By default, `add` keeps existing files that differ from the registry. If `list` shows Button as `partial`, run `update button` to finish the installation. Before removing a component, use `remove button --dry-run` to see which files would be removed. [Updates, conflict handling, and CI options](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli#brutx-vue-update) · [Remove components](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli#brutx-vue-remove)

## Check configuration and diagnose issues

```bash
pnpm dlx brutx-vue@latest list
pnpm dlx brutx-vue@latest doctor
```

`list` shows the local installation status. `doctor` checks configuration, CSS, aliases, and dependencies. Preview fixes with `doctor --fix --dry-run`. Run `info button` for component information or `diff button` to compare local files with the registry. [Diagnostic options](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli#brutx-vue-doctor)

For custom directories or aliases, edit the generated `components.json` and check the TypeScript path mappings. `sharedBase` sets the base directory for shared files, and `aliases.utils` sets the utilities import reference. Check the project configuration and generated paths to locate the utilities file. [Configuration field reference](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli#configuration-field-reference)

## Node.js programmatic API

Install `brutx-vue` as a project dependency to call `brutx-vue/api` from a Node.js ESM script.

```ts
import { diagnose } from 'brutx-vue/api'

const report = await diagnose({ cwd: process.cwd() })
console.log(report.summary)
```

The API also exposes `repair`, `generateProjectSbom`, and `writeComponentFiles`. After writing component files, commit or roll back the transaction to release the project write lock. [Programmatic API reference](https://lidaixingchen.github.io/brutxui-vue3/en/guide/cli#programmatic-api)

## License

Licensed under the [MIT License](../../LICENSE).
