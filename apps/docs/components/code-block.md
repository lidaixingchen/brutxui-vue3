---
title: CodeBlock 代码块
description: 新粗野主义风格的代码块组件，集成 Prism 语法高亮、文件名称、语言标签以及浮动复制按钮。
---

# CodeBlock 代码块

专门用于展示格式化代码或脚本的卡片式容器。内置 Prism 语法高亮，具有高对比度的顶栏、复制动作反馈、并支持开启行号。

## 预览

<ComponentPreview>
  <CodeBlockDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="code-block" />

::: tip 依赖提示
通过 npm 安装组件库时，包管理器会安装 `prismjs` 和 `@types/prismjs`。通过 CLI 安装 CodeBlock 源码时，CLI 会安装这两个依赖，并将语言模块声明随源码一起复制到项目中。
:::

## 用法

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

## 折叠与展开

通过 `maxLines` 属性可以限制代码区域的最大可见行数。当代码实际行数**大于** `maxLines` 时，代码区域会被裁剪到指定行数，并在底部展示"展开"按钮；展开后按钮切换为"收起"，再次点击可恢复折叠。展开/收起按钮的文本通过 `useLocale()` 的 `t()` 国际化，默认为"展开"/"收起"。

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

::: tip 说明
`maxLines` 默认为 `undefined`，此时不做任何裁剪；只有当代码实际行数超过该值时才会出现展开/收起按钮。裁剪同时作用于行号栏与代码主体，按钮使用 `Button` 组件（`variant="outline"` `size="sm"`）。
:::

## 功能特性

- **语法高亮**：使用 Prism 高亮 JavaScript、TypeScript、Python、Rust、Go 等语言，按需加载语言模块。
- **文件名对比度**：顶栏文件名使用完整的 `brutal-fg` 语义前景色；自定义主题应确保 `--brutal-fg` 与 `--brutal-muted` 的对比度满足 WCAG AA。
- **复制按钮**随顶栏按页面方向排列。点击按钮可复制完整源码，包括折叠的行。
- **横向滚动**仅在长行超出容器时启用。按 Tab 进入代码区，用左右方向键滚动，折叠时也可以读完可见行。源码始终从左向右排列。
- **行号**在设置 `show-line-numbers` 后固定在代码区左侧，用实线与源码分隔。
- **折叠展开**：通过 `maxLines` 属性限制代码区域可见行数，超出部分自动裁剪并提供"展开"/"收起"按钮，适合在有限空间内展示长代码。
- **插槽扩展**：使用默认插槽可跳过内置高亮，直接渲染自定义 HTML 内容（如使用 Shiki 等其他高亮引擎时）。
- **纯文本回退**：省略 `language`、传入未支持的语言或语言模块加载失败时，组件渲染纯文本。

## 支持的语言

`language` 属性支持以下语言（含常见别名）：

| 语言 | 可用值 |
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

如需高亮更多语言，可用默认插槽渲染自定义高亮内容。

## 自定义高亮配色

高亮颜色通过 `--brutal-code-*` CSS 变量控制，与 `--brutal-primary` 等设计令牌解耦，便于在任意主题下结合背景色校准对比度。可通过覆盖这些变量自定义配色：

基础代码文本色由 `--brutal-code-foreground` 控制，亮色下默认跟随 `--brutal-fg`，暗色下主题已覆盖为 `#f3f4f6`：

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

## API 参考

<ComponentApi name="code-block" />

## 插槽

::: warning 插槽与 `code` prop 的契约
使用默认插槽时，**复制按钮复制的文本与行号仍基于 `code` prop**（而非插槽渲染内容）。若插槽内容与 `code` 不一致，行号会与展示内容错位、复制的也是 `code` 的文本。请确保传入的 `code` 与插槽内容保持一致（例如都传入同一份代码文本），或仅在无需行号/复制的场景使用插槽。
:::

## 可访问性

- **键盘操作**：复制按钮和展开/收起按钮支持 Tab 键聚焦，Enter/Space 键触发
- **ARIA 属性**：复制按钮自动设置 `aria-label`，提供操作说明
- **语义化标记**：代码内容使用 `<pre>` 和 `<code>` 标签包裹，符合语义化标准
- **高对比度**：语法高亮配色通过 CSS 变量控制，确保在深色/浅色主题下均满足对比度要求
