<script setup lang="ts">
import { computed } from 'vue'
import type { LabelledContentAttributes } from '@/lib/field-attributes'
import { cn } from '@/lib/utils'
import { brutalShapeVariants } from './brutal-shape-variants'
import { renderShapeSvg, shapeViewBox } from './shapes'

interface BrutalShapeProps extends /* @vue-ignore */ LabelledContentAttributes {
    /** 图腾名称（见 shapes 图腾库清单） */
    name: string
    /** 渲染边长（px） */
    size?: number | string
    /** 填充色，默认引用语义令牌以联动主题预设与暗色 */
    color?: string
    /** 描边色，默认引用前景令牌 */
    stroke?: string
    /** 描边宽度（viewBox 100 坐标系单位） */
    strokeWidth?: number | string
    /** 装饰图形对读屏隐藏，语义图形通过 aria-label 或 aria-labelledby 命名 */
    decorative?: boolean
    /** 自定义 CSS 类名 */
    class?: string
}

const props = withDefaults(defineProps<BrutalShapeProps>(), {
    size: 32,
    color: 'var(--brutal-accent, #FFE66D)',
    stroke: 'var(--brutal-fg, #000000)',
    strokeWidth: 3,
    decorative: true,
    class: undefined,
})

const classes = computed(() => cn(brutalShapeVariants(), props.class))

const viewBox = computed(() => shapeViewBox(props.strokeWidth))

const shapeSvg = computed(() => {
    const svg = renderShapeSvg(props.name)
    if (svg === null) {
        console.warn(`[BrutalShape] 未知图腾名称 "${props.name}"，已跳过渲染`)
        return ''
    }
    return svg
})

const hasSvg = computed(() => shapeSvg.value !== '')
</script>

<template>
    <svg
        v-if="hasSvg"
        :class="classes"
        :width="props.size"
        :height="props.size"
        :viewBox="viewBox"
        :role="props.decorative ? undefined : 'img'"
        :fill="props.color"
        :stroke="props.stroke"
        :stroke-width="props.strokeWidth"
        stroke-linejoin="round"
        :aria-hidden="props.decorative ? 'true' : undefined"
        focusable="false"
        v-html="shapeSvg"
    />
</template>
