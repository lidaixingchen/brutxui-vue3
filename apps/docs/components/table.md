---
title: Table 表格
description: 数据表格，拥有高对比度表头、斑马纹行和硬边缘网格线。
---

# Table 表格

新粗野主义风格数据表格，包含 8 个可组合子组件，用于结构化表格数据展示。基于原生 HTML 表格元素构建，支持表头变体、表尾变体及无障碍标签。

## 预览

<ComponentPreview>
  <TableDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="table" />

## 用法

```vue
<script setup lang="ts">
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell, TableCaption, TableFooter } from 'brutx-ui-vue/table'
</script>

<template>
    <Table>
        <TableCaption>近期发票</TableCaption>
        <TableHeader>
            <TableRow>
                <TableHead class="whitespace-nowrap">发票编号</TableHead>
                <TableHead>状态</TableHead>
                <TableHead class="text-end tabular-nums">金额</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            <TableRow>
                <TableHead scope="row" class="whitespace-nowrap">INV001</TableHead>
                <TableCell>已支付</TableCell>
                <TableCell class="text-end tabular-nums">$250.00</TableCell>
            </TableRow>
            <TableRow>
                <TableHead scope="row" class="whitespace-nowrap">INV002</TableHead>
                <TableCell>待处理</TableCell>
                <TableCell class="text-end tabular-nums">$150.00</TableCell>
            </TableRow>
        </TableBody>
        <TableFooter>
            <TableRow>
                <TableCell :colspan="2">合计</TableCell>
                <TableCell class="text-end tabular-nums">$400.00</TableCell>
            </TableRow>
        </TableFooter>
    </Table>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `Table` | 带网格线与横向滚动区域的表格 |
| `TableHeader` | 表头区域（`<thead>`） |
| `TableBody` | 表体区域（`<tbody>`） |
| `TableFooter` | 表尾区域（`<tfoot>`） |
| `TableRow` | 表格行（`<tr>`），带底部边框 |
| `TableHead` | 头部单元格（`<th>`），粗体文字 |
| `TableCell` | 数据单元格（`<td>`） |
| `TableCaption` | 表格标题（`<caption>`） |

## API 参考

<span id="通用属性"></span>
<span id="table"></span>
<span id="tableheader-tablehead"></span>
<span id="tablefooter"></span>

<ComponentApi name="table" />

## 可访问性

当列宽超出容器时，按 `Tab` 聚焦滚动区域，再用左右方向键查看其余列。完整显示所有列时，滚动区域自动退出 Tab 顺序。

使用 `TableCaption` 显示表格标题。省略可见标题时可用 `aria-label` 为表格命名。`TableHead` 默认标注列，设置 `scope="row"` 可标注行。

```vue
<script setup lang="ts">
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from 'brutx-ui-vue/table'
</script>

<template>
    <Table aria-label="近期发票列表">
        <TableHeader>
            <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>金额</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            <TableRow>
                <TableCell>发票 #001</TableCell>
                <TableCell>$250.00</TableCell>
            </TableRow>
        </TableBody>
    </Table>
</template>
```

- **语义化标记**：使用原生 `<table>`、`<thead>`、`<tbody>`、`<tfoot>`、`<th>`、`<td>`、`<caption>` 元素，确保辅助技术正确解析表格结构
