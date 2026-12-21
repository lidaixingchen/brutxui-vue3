---
title: CodeBlock
description: Neo-Brutalist code block component with integrated Prism syntax highlighting, file name, language badge, and floating copy button.
translated: true
---

# CodeBlock

A card-style container designed for displaying formatted code or scripts. Features built-in Prism syntax highlighting, a high-contrast top bar, copy action feedback, and optional line numbers.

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

The `maxLines` prop limits the maximum visible lines in the code area. When the actual line count **exceeds** `maxLines`, the code area is clipped to the specified number of lines and an "Expand" button appears at the bottom. After expanding, the button switches to "Collapse", and clicking again restores the collapsed state. The expand/collapse button text is internationalized via `useLocale()` `t()`, defaulting to "Expand"/"Collapse".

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

`maxLines` defaults to `undefined`, meaning no clipping is applied. The expand/collapse button only appears when the actual line count exceeds this value. Clipping applies to both the line number gutter and the code body. The button uses the `Button` component (`variant="outline"` `size="sm"`).

## Features

- **Syntax Highlighting**: Uses Prism to highlight JavaScript, TypeScript, Python, Rust, Go, and other languages. Grammar modules load on demand.
- **Filename Contrast**: The header filename uses the full `brutal-fg` semantic foreground color. Custom themes should keep `--brutal-fg` and `--brutal-muted` at WCAG AA contrast.
- The **copy button** follows the page direction in the header. It copies the full source, including collapsed lines.
- **Horizontal scrolling** is available when a line is wider than the code area. Press Tab to focus the code area, then use the left and right arrow keys to read the line, even when the block is collapsed. Code always reads from left to right.
- **Line numbers** stay on the left as you scroll. Set `show-line-numbers` to display them beside a solid divider.
- **Collapse/Expand**: Use the `maxLines` prop to limit visible lines in the code area. Excess lines are automatically clipped with "Expand"/"Collapse" buttons, ideal for displaying long code in limited space.
- **Slot Extension**: Use the default slot to bypass built-in highlighting and render custom HTML content directly (e.g., when using other highlighters like Shiki).
- **Plain Text Fallback**: CodeBlock renders plain text when you omit `language`, choose an unsupported language, or a grammar module fails to load.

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

::: warning Slot / `code` prop contract
When using the default slot, **the text copied by the copy button and the line numbers are still derived from the `code` prop** (not the slot's rendered content). If the slot content differs from `code`, line numbers will misalign with what is shown and copying will copy `code`'s text. Keep `code` consistent with the slot content (e.g., pass the same code text), or only use the slot when line numbers / copy are not needed.
:::

## Accessibility

- **Keyboard Operation**: Copy and expand/collapse buttons support Tab focus and Enter/Space activation
- **ARIA Attributes**: Copy button automatically sets `aria-label` for operation description
- **Semantic Markup**: Code content is wrapped in `<pre>` and `<code>` tags following semantic standards
- **High Contrast**: Syntax highlight colors are controlled via CSS variables, ensuring contrast requirements are met in both dark and light themes
