---
title: CodeBlock
description: A Neo-Brutalist code block with on-demand syntax highlighting, line numbers, collapsible previews and copy feedback.
translated: true
---

# CodeBlock

Use `CodeBlock` to display source code. The header shows the language and file name. Readers can copy the full source, expand a preview or follow along with line numbers.

## Demo

<ComponentPreview>
  <CodeBlockDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="code-block" />

Installing the component library from npm also installs `prismjs` and `@types/prismjs`. When you install CodeBlock through the CLI, it installs both dependencies and copies the grammar module declarations with the component source.

## Usage

```vue
<script setup>
import { CodeBlock } from 'brutx-ui-vue/code-block'

const codeString = `const app = createApp(App)
app.mount('#app')`
</script>

<template>
    <CodeBlock
        :code="codeString"
        language="javascript"
        filename="main.js"
        show-line-numbers
    />
</template>
```

## Collapse and Expand

Set `maxLines` to a positive integer to preview the first few lines. An expand button appears in the header when the code exceeds that limit. Line numbers, screen reader output and horizontal scrolling follow the built-in preview.

```vue
<script setup>
import { CodeBlock } from 'brutx-ui-vue/code-block'

const longCode = `function quickSort(arr) {
    if (arr.length <= 1) return arr
    const pivot = arr[0]
    const left = arr.slice(1).filter(x => x < pivot)
    const right = arr.slice(1).filter(x => x >= pivot)
    return [...quickSort(left), pivot, ...quickSort(right)]
}

const sorted = quickSort([3, 1, 4, 1, 5, 9, 2, 6])
console.log(sorted)`
</script>

<template>
    <CodeBlock
        :code="longCode"
        language="javascript"
        filename="quicksort.js"
        :max-lines="6"
    />
</template>
```

Omit `maxLines` to display all lines. Zero, negative and fractional values also display the full source. Updates to an expanded file keep it open until `filename` changes or the source fits the preview.

## Features

- **Highlighting** uses Prism and loads languages on demand. The current source appears as plain text while loading, if loading fails or if a language is unsupported.
- **Copy** preserves the full source, including collapsed lines and original line endings. The button shows whether the copy succeeded.
- **Line numbers** stay on the left when scrolling horizontally. Enable them with `show-line-numbers`.
- **The header** follows the page direction. Code stays left to right. When customizing a theme, check the contrast between the file name in `--brutal-fg` and the `--brutal-muted` background.

## Supported Languages

The `language` prop supports the following languages (including common aliases):

| Language | Available Values |
|------|--------|
| HTML / XML / SVG | `markup`, `html`, `xml`, `svg` |
| CSS | `css`, `scss` |
| JavaScript | `javascript`, `js` |
| TypeScript | `typescript`, `ts` |
| JSX / TSX | `jsx`, `tsx` |
| JSON | `json` |
| Bash / Shell | `bash`, `sh`, `shell` |
| Python | `python`, `py` |
| SQL | `sql` |
| Java | `java` |
| C / C++ | `c`, `cpp` |
| Go | `go` |
| Rust | `rust` |
| YAML | `yaml`, `yml` |
| Markdown | `markdown`, `md` |

To highlight additional languages, render your own highlighted content in the default slot.

## Custom Highlight Colors

Highlight colors are controlled via `--brutal-code-*` CSS variables, decoupled from `--brutal-primary` and other design tokens, making it easy to calibrate contrast against any background. Customize colors by overriding these variables:

The base code text color is controlled by `--brutal-code-foreground` — it follows `--brutal-fg` by default in light mode, and the theme overrides it to `#f3f4f6` in dark mode:

```css
:root {
    --brutal-code-keyword: #00838f;
    --brutal-code-function: #c62828;
    --brutal-code-string: #2e7d32;
    --brutal-code-number: #c0392b;
    --brutal-code-comment: #6b7280;
    --brutal-code-operator: #1565c0;
    --brutal-code-variable: #9c27b0;
    --brutal-code-punctuation: #4b5563;
}

.dark {
    --brutal-code-foreground: #f3f4f6;
    --brutal-code-keyword: #26c6da;
    --brutal-code-function: #ff7043;
    --brutal-code-string: #66bb6a;
    --brutal-code-number: #ef5350;
    --brutal-code-comment: #9ca3af;
    --brutal-code-operator: #42a5f5;
    --brutal-code-variable: #ce93d8;
    --brutal-code-punctuation: #d1d5db;
}
```

## API Reference

<ComponentApi name="code-block" />

## Slots

Use the default slot for custom highlighting. Its `code` prop contains the currently visible source and updates as the block expands or collapses. Pass it to your renderer to keep the output, line numbers and scroll area aligned.

```vue
<script setup lang="ts">
import { CodeBlock } from 'brutx-ui-vue/code-block'

const colors = ['Ink', 'Ochre', 'Cobalt'].join('\n')
</script>

<template>
    <CodeBlock v-slot="{ code }" :code="colors" filename="palette.txt" :max-lines="2" show-line-numbers>
        <span class="font-black">{{ code }}</span>
    </CodeBlock>
</template>
```

Line numbers and the copied text come from the original `code` prop. A slot that always renders the full source is clipped by height, so hidden long lines can still widen the scroll area.

## Accessibility

- Tab to the copy and expand controls. Press Enter or Space to activate them. Each control uses the file name as its accessible description, falling back to the language name.
- The expand button links to the source area through `aria-controls` and announces its state through `aria-expanded`. Keyboard focus stays in the header after expansion.
- When a visible line overflows, Tab to the code area and use the arrow keys to scroll horizontally. If every line fits, Tab moves to the next control.
