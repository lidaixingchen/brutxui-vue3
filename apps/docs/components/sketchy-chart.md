---
title: SketchyChart 手绘图表
description: SVG 手绘图表，支持完整数据、正负值、统一格式化与等价数据表。
---

# SketchyChart 手绘图表

用折线比较趋势，用柱形对照正负变化，用饼图展示占比。每张手绘图都附有一张可展开的完整数据表。

## 预览

<ComponentPreview>
  <SketchyChartDemo />
</ComponentPreview>

选择图表类型，再悬停或轻触图形查看数值。也可以按 Tab 聚焦“浏览数据项”，用方向键逐项查看，或展开数据表核对所有数值。

## 安装

<InstallationTabs componentName="sketchy-chart" />

### 手动复制范围

按照[手动安装指南](../guide/installation-manual)导出源码，将示例的 `add button` 改为 `add sketchy-chart`。安装面板列出了目标项目需要的包。

从临时项目的 `src/` 复制下列内容，保留目录结构。目标已有同名文件时，先比较再合并。

- `components/ui/` 下的 `sketchy-chart`、`button`、`slider`、`tooltip` 和 `table` 目录。
- `components/brutx/shared/` 中的工具、组合式函数和类型。
- `locales/` 和 `brutx-tokens.css`。

在全局 CSS 中引入令牌文件，确保 `@/` 指向 `src/`。使用本地源码时，把下方示例中的包导入换成以下本地导入。

```ts
import SketchyChart from '@/components/ui/sketchy-chart/SketchyChart.vue'
```

## 用法

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: '一月', value: 30 },
    { label: '二月', value: -15 },
    { label: '三月', value: 45 },
]
</script>

<template>
    <SketchyChart title="月度净变化" description="交易笔数" :data="data" />
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `line` | 折线图，带阴影填充区和拐点圆圈 |
| `bar` | 柱状图，带 Hatch 斜线填充和硬投影 |
| `pie` | 饼图，使用设计令牌色板和粗黑边框 |

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: '北区', value: 18 },
    { label: '南区', value: -12 },
    { label: '东区', value: 0 },
    { label: '西区', value: 9 },
]
</script>

<template>
    <SketchyChart title="各区订单净变化" type="bar" :data="data" />
</template>
```

## 手绘抖动

`sketchiness` 越大，手绘线条的起伏越明显。可以从 0 到 10 之间选值观察变化，组件会使用传入值。

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: '一月', value: 30 },
    { label: '二月', value: -15 },
    { label: '三月', value: 45 },
]
</script>

<template>
    <SketchyChart title="月度净变化" :data="data" :sketchiness="8" />
</template>
```

## 数据处理

- **折线与柱图**：接受有限正数、负数与零。坐标范围包含零及实际极值，柱体与折线面积以零为基线。
- **饼图**：接受有限非负数，按完整数据计算占比；零值保留在图例、选择器与表格中，不生成扇区。极小比例若无法形成可绘制扇区，同样保留原始读数，鼠标命中以实际绘制的扇区为准。
- **无效值**：存在 `NaN`、无穷值或饼图负值时，整图显示无效状态，表格标识错误单元格并保留全部标签。
- **空与全零**：空数组显示暂无数据；全零折线与柱图仍显示零值；全零饼图显示总量为零，占比不可计算。
- **类别完整性**：超过 30 项也保留全部数据和端点，只减少可见类别刻度。密集图形可通过完整表格读取。
- 折线图和柱状图按输入顺序从左向右绘制。右向左页面中，读数滑块仍与横轴一致，右键读取下一项，左键读取上一项。
- 饼图图例根据图表所在容器的宽度分栏。窄栏中每行显示一个类别，金额和占比放不下时换行。
- **格式化**使用 `valueFormatter` 显示完整读数。它只接收有效有限值，应保持确定且无副作用。窄图会缩短类别标签，纵轴刻度空间不足时改用本地化数字或科学计数法。提示和数据表保留完整读数。百分比独立按语言环境格式化，舍入合计可能不等于 100%。

## 数据语义迁移

负数现在保留符号，饼图负数会触发无效状态；超过 30 项的数据完整绘制。若业务需要绝对值、聚合或抽样，请在传入数据前明确处理，同时说明处理口径。`title` 应区分页面中的多个图表，`description` 可说明单位、统计口径及重要趋势。

## 完整类别与静态读数

下面的 31 项示例完整保留每天的数据。聚焦选择器后按 End，可直接读取第 31 天；再按 Home 回到首项。展开数据表可检查全部 31 行，图形上减少刻度不影响数据数量。

<ComponentPreview align="start">
  <SketchyChartCompleteDataDemo />
</ComponentPreview>

切换“静态图形”会设置 `interactive=false`，关闭图形提示与逐项选择器，数据表仍可展开。静态模式适合只需展示概览、通过表格查询明细的页面。

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const dailyChanges = [12, -8, 0, 16, -4, 9, 3]
const daysInMonth = 31
const data = Array.from({ length: daysInMonth }, (_, index) => ({
    label: `第 ${index + 1} 天`,
    value: dailyChanges[index % dailyChanges.length]!,
}))
</script>

<template>
    <SketchyChart title="31 天净变化" type="bar" :data="data" :interactive="false" />
</template>
```

## 数据状态示例

切换单项、空数组、全零、无效数值、饼图负值和极小比例，观察图形状态、读数入口与数据表。单项使用只读焦点入口；空与无效数据提供状态说明；全零饼图的占比不可计算。

<ComponentPreview align="start">
  <SketchyChartStatesDemo />
</ComponentPreview>

“极小比例”输入为 `1e-15` 与 `Number.MAX_VALUE`，使用科学计数格式便于阅读。极小项不占据可绘制扇区，仍可通过图例、选择器和数据表读取原始值。显示的 `0%` 是百分比舍入结果，不表示原始值为零。

## 读数交互

鼠标在折线的最近横向位置、柱图类别区域或饼图扇区上读取数据；饼图图例也可读取零值。提示可移入，Esc 关闭后同项微小移动保持关闭。触摸点击选中，再次点击同项或点击外部关闭，滑动保留页面滚动。

“浏览数据项”选择器按输入顺序包含全部类别。方向键逐项读取，Home/End 跳至首尾，Tab 正常离开。单项、空数据与无效数据使用只读焦点区域。鼠标活动与选择器的位置独立；数据数组替换、增删重排、标签或数值变化及类型切换会清除提示并重置探索位置。滚动和缩放保留活动项，语言及格式化函数变化刷新文本。

设置 `:interactive="false"` 显示静态图形；完整数据表入口仍可使用。稠密图形通过选择器或数据表逐项读取，像素可辨识性取决于可用空间。

## 动态数据更新

选择替换、倒序或切换类型后，更新会在 3 秒后执行。再选一次可以重新安排操作，重置会取消等待并恢复初始数据。试着在更新前聚焦滑块并按 End。更新后读数会回到第一项，焦点留在滑块上。

<ComponentPreview align="start">
  <SketchyChartUpdatesDemo />
</ComponentPreview>

在业务页面中直接更新响应式数据即可。

## 统一格式化示例

金额通过 `Intl.NumberFormat` 格式化为人民币元。提示、图例和数据表显示完整金额，坐标轴有足够空间时也使用该格式。饼图占比由原始金额计算并独立格式化。

<ComponentPreview align="start">
  <SketchyChartFormattingDemo />
</ComponentPreview>

切换报表，比较柱状图中的金额和饼图中的占比。

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: '一月', value: -1200 },
    { label: '二月', value: 0 },
    { label: '三月', value: 3200.5 },
]
const currency = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' })
</script>

<template>
    <SketchyChart title="月度净收入" type="bar" :data="data" :value-formatter="currency.format" />
</template>
```

## Tooltip 插槽

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: '桌面端', value: 45 },
    { label: '移动端', value: 35 },
    { label: '平板', value: 15 },
    { label: '其他', value: 5 },
]
</script>

<template>
    <SketchyChart title="设备访问占比" type="pie" :data="data">
        <template #tooltip="{ label, formattedValue, formattedPercentage }">
            {{ label }} · {{ formattedValue }}
            <span v-if="formattedPercentage">({{ formattedPercentage }})</span>
        </template>
    </SketchyChart>
</template>
```

插槽提供 `index`、`label`、原始 `value`、`formattedValue`，以及饼图的 `percentage`（0 到 1）与 `formattedPercentage`。其他图形或占比不可计算时，两个占比字段为 `undefined`。插槽仅承载展示内容，请勿放置链接、按钮或输入控件；等价读数由选择器与数据表提供。

## API 参考

<ComponentApi name="sketchy-chart" />

## 可访问性

- **图形语义**：SVG 使用 `role="img"`，通过实例唯一 ID 关联可见标题、业务说明和数据状态。
- **键盘读数**：选择器仅有一个焦点 thumb，`aria-valuetext` 包含类别、格式化数值、位置、总项数与饼图占比。视觉提示不重复播报。Dialog 中第一次 Esc 关闭提示，下一次关闭弹窗。
- **等价读数**：“查看数据表”按钮支持键盘展开，焦点保留在按钮，完整语义表格包含标题与列头；饼图表格包含占比。
- **辅助说明**：业务方提供图表标题和必要趋势描述，帮助区分图表并理解其含义。
