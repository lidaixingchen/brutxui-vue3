---
title: 粗野主义图表设计范式
description: Neobrutalism 图表体系：原生手绘组件 SketchyChart 与 ECharts 主题接入
---

# 粗野主义图表设计范式

需要随 BrutxUI 主题显示的折线图、柱状图或饼图时，使用 **SketchyChart**。需要多坐标轴、视图联动或同图展示多个系列时，可接入 **ECharts**，并以提供的主题 JSON 作为样式起点。

---

## 原生手绘组件：SketchyChart

`SketchyChart` 内置基于 SVG `feTurbulence` 与 `feDisplacementMap` 的动态抖动滤镜，渲染具有新粗野主义特色的手绘边框、斜线填充（Hatch）与同心圆数据点。

### 基础用法

在应用入口引入 `brutx-ui-vue/style.css`，加载图表样式和主题令牌。

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const monthlyData = [
    { label: '1月', value: 120 },
    { label: '2月', value: 200 },
    { label: '3月', value: 150 },
    { label: '4月', value: 280 },
    { label: '5月', value: 220 },
]
</script>

<template>
    <div class="flex flex-col gap-6">
        <!-- 折线图 -->
        <SketchyChart
            type="line"
            :data="monthlyData"
            :width="560"
            :height="300"
            :sketchiness="2"
        />

        <!-- 柱状图 -->
        <SketchyChart
            type="bar"
            :data="monthlyData"
            :width="560"
            :height="300"
        />

        <!-- 饼图 -->
        <SketchyChart
            type="pie"
            :data="monthlyData"
            :width="400"
            :height="300"
        />
    </div>
</template>
```

### Props

属性、交互、数值格式化与数据表格见 [SketchyChart 组件文档](/components/sketchy-chart)。上下文未说明数据含义时，为图表设置标题和说明。

---

## 复杂图表：ECharts 主题接入

[下载主题 JSON](/echarts/brutxui-theme.json)，保存到业务项目。文件中的颜色来自 Classic 亮色预设。周围的 BrutxUI 主题变化时，如果图表也要切换配色，请使用新色值更新图表配置。

主题使用主色、辅助色、强调色、成功状态色和信息色作为系列配色，也设置了坐标轴、提示卡片与柱体实线边框。

### 接入代码

在业务项目中执行 `pnpm add echarts`，将下载的文件放在示例组件旁。等容器挂载后创建图表，组件卸载时释放图表实例。主题注册见 [ECharts 主题指南](https://echarts.apache.org/handbook/en/concepts/style/#theme)。

<<< @/.vitepress/examples/echarts-theme.vue.txt{vue}

### 主题 JSON 维护

项目在构建时通过脚本从 `design-tokens.ts` 自动同步导出主题 JSON：

```bash
# 生成并同步主题文件
pnpm --filter brutx-ui-vue generate:echarts-theme

# 校验磁盘产物与 design-tokens 派生结果一致性
pnpm --filter brutx-ui-vue exec tsx scripts/generate-echarts-theme.ts --check
```
