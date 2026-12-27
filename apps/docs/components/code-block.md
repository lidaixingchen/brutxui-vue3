---
title: CodeBlock 代码块
description: 支持按需语法高亮、行号、折叠预览和复制反馈的新粗野主义代码块。
---

# CodeBlock 代码块

用 `CodeBlock` 展示源码。顶栏标明语言和文件名，读者可以复制完整代码、展开预览，或用行号定位一段代码。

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

将 `maxLines` 设为正整数，就能在有限的空间里预览前几行。代码超出上限时，顶栏会出现展开按钮。行号、朗读内容和横向滚动范围都随内置预览更新。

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

省略 `maxLines`，或传入零、负数和小数时，组件显示全部代码。展开后，同一文件的内容更新会保留展开状态。更换 `filename` 或代码缩短到上限以内时，展开状态会重置。

## 功能特性

- **语法高亮**使用 Prism 按需加载语言模块。加载期间、加载失败或语言不受支持时，组件显示当前源码的纯文本。
- **复制按钮**始终复制完整原文，包括折叠的行和原始换行符。复制成功或失败时，按钮会显示结果。
- **行号**通过 `show-line-numbers` 启用。横向滚动时，行号固定在代码左侧。
- **顶栏**随页面方向排列。代码始终从左向右显示。文件名使用 `--brutal-fg`，自定义主题时请检查它与 `--brutal-muted` 背景的对比度。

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

用默认插槽渲染自定义高亮。插槽参数 `code` 是当前可见的源码，展开时会自动更新。把它传给自己的渲染器，可使高亮、行号和滚动范围对齐。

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

行号和复制内容都以传入的 `code` 属性为准。若插槽始终渲染完整文本，折叠仅限制显示高度，较长的隐藏行仍会影响横向滚动。

## 可访问性

- 用 Tab 依次访问复制和展开按钮，按 Enter 或空格执行操作。按钮的朗读说明包含文件名，省略文件名时使用语言名称。
- 展开按钮用 `aria-controls` 关联代码区，`aria-expanded` 表示当前展开状态。展开时键盘焦点留在顶栏。
- 可见代码超宽时，用 Tab 进入代码区，按左右方向键滚动。短行全部可见时，Tab 会直接进入下一个控件。
