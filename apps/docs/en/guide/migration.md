# Migration Guide

Check the changes between your installed and target versions, then test the imports and interactions your application uses.

---

## Overview & Version Compatibility

A `0.x` upgrade can change public APIs and behavior. For version-specific changes, consult the [UI changelog](https://github.com/lidaixingchen/brutxui-vue3/blob/main/packages/ui/CHANGELOG.md) or the [CLI changelog](https://github.com/lidaixingchen/brutxui-vue3/blob/main/packages/cli/CHANGELOG.md). For components installed as source, use the [CLI update workflow](./cli#brutx-vue-update) to preview changes and review conflicts.

| Module | Nature of Change | Impact Scope | Applicable / Introduced Version |
| --- | --- | --- | --- |
| **Public API Contract Convergence** | Structural optimization | Export scope from root entry, subpath import rules | `v0.10.0+` |
| **Props Type Inference** | Recommended practice | Component Props type definition approach | `v0.10.0+` |
| **Selector Internal Helpers** | Removal / Encapsulation | Internal functions like `useClearableSelection` | `v0.10.0+` |
| **Button Effect (Glitch) Control** | Behavioral change | `Button` effect prop and programmatic playback | `v0.9.0+` |
| **CLI Source Mode Types Placement** | Directory specification | Shared types location in source installation mode | `v0.9.0+` |
| **Style & Asset Consumption** | Architectural note | Subpath imports and CSS stylesheet delivery boundaries | All versions |

---

## 1. Public API Contract & Standard Imports

BrutxUI uses a unified API Contract for module declaration and export projection.

### 1. Root Entry vs. Subpath Imports

- **Root entry (`brutx-ui-vue`)**: Exports foundational components (such as `Button`, `Card`, `Badge`), shared variants, and headless utilities.
- **Named subpaths (`brutx-ui-vue/<module>`)**: Used to load composite components (such as `Combobox`, `TreeSelect`, `Cascader`, `DataTable`) along with their specialized types and variants, as well as standalone composables (such as `brutx-ui-vue/useReducedMotion`).

<<< @/.vitepress/examples/migration-api.ts#imports{ts}

For a dialog, import the root and trigger from `reka-ui` and the styled parts from BrutxUI.

```ts
import { DialogRoot, DialogTrigger } from 'reka-ui'
import { DialogContent, DialogDescription, DialogTitle } from 'brutx-ui-vue/dialog'
```

### 2. Best Practices for Props Type Inference

If your code imported a named props type such as `ButtonProps`, derive the type from the component with `InstanceType<typeof Component>['$props']`.

<<< @/.vitepress/examples/migration-api.ts#props-inference{ts}

---

## 2. Selector Internal Helpers Convergence

### Background

The following selector helpers were removed from the public npm API in `v0.10.0`.
- `useClearableSelection`
- `useSelectableTrigger`
- `useSelectionDisplayText`
- `useTransferPanelSelection`

### Migration & Alternatives

Use `v-model`, props, slots, and events on `Combobox`, `Cascader`, `TreeSelect`, or `Transfer` to manage selection.

<<< @/.vitepress/examples/migration-api.ts#selector-usage{ts}

> [!NOTE]
> Core business data types like `ComboboxOption`, `CascaderOption`, `CascaderValue`, `TreeNode`, `SelectionMode`, and `TransferDataItem` remain public and should be imported from their respective subpaths.

---

## 3. Explicit Button Effect Control & Lifecycle

### Description

Set `effect="glitch"` on the button. With the default `effect="none"`, neither `glitch-trigger="autoplay"` nor the exposed `play()` method starts playback. Disabled and loading states, reduced motion, and `<KeepAlive>` deactivation suspend playback. Unmounting releases the effect's resources.

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue'
</script>

<template>
  <Button effect="glitch" glitch-trigger="autoplay">Preview effect</Button>
</template>
```

For motion-sensitive environments, pair this with the `useReducedMotion` composable for graceful degradation:

<<< @/.vitepress/examples/migration-api.ts#reduced-motion{ts}

---

## 4. Shared Types in CLI Source Installation Mode

For projects using the CLI (`brutx-vue add <component>`) to copy source code:
- When `components.json` sets `sharedBase`, shared types are installed in its `types/` subdirectory.
- Without `sharedBase`, shared types are installed next to the directory resolved from `aliases.composables`, for example in `src/types/` if composables resolve to `src/composables/`.
- Run `brutx-vue diff <component>` and `brutx-vue update <component> --dry-run` to review upstream changes and see whether any files need conflict resolution.

---

## 5. Style Consumption & Performance Costs

BrutxUI delivers styles compiled into a **single consolidated stylesheet**:
- Importing via subpaths (e.g. `import { Combobox } from 'brutx-ui-vue/combobox'`) limits the set of JavaScript modules reachable from that import. Measure the production bundle to see the effect.
- Import the shared stylesheet once in your app entry.
  ```ts
  import 'brutx-ui-vue/style.css'
  ```
- When analyzing bundle cost, measure tree-shaken JavaScript savings and CSS stylesheet size independently.
