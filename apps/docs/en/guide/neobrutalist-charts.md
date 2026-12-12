---
title: Neobrutalist Chart Design Paradigm
description: "Neobrutalism Chart System: Native SketchyChart Component and ECharts Theme Integration"
---

# Neobrutalist Chart Design Paradigm

Use **SketchyChart** for a line, bar, or pie chart that follows your BrutxUI theme. Use **ECharts** when you need features such as multiple axes, linked views, or multiple series in one plot. The downloadable JSON provides a starting palette and styles for ECharts.

---

## Native Component: SketchyChart

`SketchyChart` incorporates dynamic perturbation filters based on SVG `feTurbulence` and `feDisplacementMap`, rendering neo-brutalist hand-drawn borders, hatch patterns, and concentric data points.

### Basic Usage

Import `brutx-ui-vue/style.css` in the app entry to load the chart styles and theme tokens.

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const monthlyData = [
    { label: 'Jan', value: 120 },
    { label: 'Feb', value: 200 },
    { label: 'Mar', value: 150 },
    { label: 'Apr', value: 280 },
    { label: 'May', value: 220 },
]
</script>

<template>
    <div class="flex flex-col gap-6">
        <!-- Line Chart -->
        <SketchyChart
            type="line"
            :data="monthlyData"
            :width="560"
            :height="300"
            :sketchiness="2"
        />

        <!-- Bar Chart -->
        <SketchyChart
            type="bar"
            :data="monthlyData"
            :width="560"
            :height="300"
        />

        <!-- Pie Chart -->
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

See the [SketchyChart component reference](/en/components/sketchy-chart) for the available props, interaction, value formatting, and data table. Include a chart title and a description when the surrounding page does not already explain the data.

---

## Complex Visualizations: ECharts Theme Integration

[Download the theme JSON](/echarts/brutxui-theme.json) and save it in your project. The file contains values generated from the light Classic preset. When the surrounding BrutxUI theme changes, update the chart options with your chosen colors if the chart also needs to change.

The theme uses the primary, secondary, accent, success status, and info tokens for series colors. It also sets axis and tooltip styles and gives bars solid borders.

### Integration Code

Run `pnpm add echarts` in the host project and place the downloaded file next to this component. Initialize the chart after the container mounts, and dispose of it when the component unmounts. See the [ECharts theme guide](https://echarts.apache.org/handbook/en/concepts/style/#theme).

<<< @/.vitepress/examples/echarts-theme.vue.txt{vue}

### Theme JSON Maintenance

The theme JSON is generated and synchronized directly from `design-tokens.ts`:

```bash
# Generate and synchronize theme file
pnpm --filter brutx-ui-vue generate:echarts-theme

# Verify consistency between on-disk output and design tokens
pnpm --filter brutx-ui-vue exec tsx scripts/generate-echarts-theme.ts --check
```
