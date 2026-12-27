<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch, type ComputedRef, type Ref, type CSSProperties, type VNode } from 'vue'
import { CollapsibleRoot, CollapsibleTrigger, CollapsibleContent, TooltipRoot, TooltipProvider, TooltipTrigger } from 'reka-ui'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { cancelAnimationFrame, getResizeObserverCtor, requestAnimationFrame } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'
import Button from '../button/Button.vue'
import Slider from '../slider/Slider.vue'
import TooltipContent from '../tooltip/TooltipContent.vue'
import { useChartInteraction } from './useChartInteraction'
import Table from '../table/Table.vue'
import TableCaption from '../table/TableCaption.vue'
import TableHeader from '../table/TableHeader.vue'
import TableHead from '../table/TableHead.vue'
import TableBody from '../table/TableBody.vue'
import TableRow from '../table/TableRow.vue'
import TableCell from '../table/TableCell.vue'
import { sketchyChartVariants } from './sketchy-chart-variants'
import { SKETCHY_CHART_DEFAULT_WIDTH_PX, SKETCHY_CHART_DEFAULT_HEIGHT_PX } from '@/lib/defaults'
import {
    createChartModel, createChartPercentageFormatter, createChartTicks, chartYPosition, createPieGeometry,
    cartesianLabelFontSize, cartesianX, createCartesianLayout, hitCartesianChart, measureCartesianLayout,
    BAR_SHADOW_OFFSET, CHART_PADDING, CHART_STROKE_WIDTH, PIE_RADIUS_RATIO, POINT_RADIUS, POINT_STROKE_WIDTH,
    FULL_PERCENTAGE_UNITS, PERCENTAGE_MULTIPLIER,
    type CartesianLayout, type CartesianLayoutInput, type ChartDataItem, type ChartDatum, type ChartModel, type ChartType, type PieGeometry,
} from './sketchy-chart-data'

interface SketchyChartProps {
    type?: ChartType
    data?: ChartDataItem[]
    title?: string
    description?: string
    valueFormatter?: (value: number) => string
    interactive?: boolean
    sketchiness?: number
    grid?: boolean
    width?: number
    height?: number
    class?: string
}
interface ChartReading extends ChartDatum {
    formattedValue: string
    formattedPercentage: string
    percentageUnits: number | undefined
    color: string
}
interface TooltipReading {
    index: number
    label: string
    value: number
    formattedValue: string
    percentage: number | undefined
    formattedPercentage: string | undefined
}
interface ChartPoint { x: number; y: number }
defineSlots<{ tooltip?: (reading: TooltipReading) => VNode[] }>()

const DEFAULT_SKETCHINESS: number = 2
const BASE_FREQUENCY_FACTOR: number = 0.015
const DASH_PATTERN: string = '4 4'
const BAR_GAP_RATIO: number = 0.25
const NUMBER_SIGNIFICANT_DIGITS: number = 12
const AXIS_SCIENTIFIC_PRECISIONS: readonly number[] = [3, 2, 1]
const HATCH_TILE_SIZE: number = 10
const PIE_COLORS: readonly string[] = [
    'var(--brutal-primary, #FF6B6B)', 'var(--brutal-secondary, #4ECDC4)',
    'var(--brutal-accent, #FFE66D)', 'var(--brutal-info, #4A90D9)',
    'var(--brutal-success, #7FB069)', 'var(--brutal-destructive, #EF476F)',
]
const TABLE_COLUMNS = [
    { field: 'label', title: 'sketchyChart.categoryHeader' },
    { field: 'formattedValue', title: 'sketchyChart.valueHeader' },
    { field: 'formattedPercentage', title: 'sketchyChart.percentageHeader' },
] as const
const props = withDefaults(defineProps<SketchyChartProps>(), {
    type: 'line', data: () => [], title: undefined, description: undefined, valueFormatter: undefined,
    sketchiness: DEFAULT_SKETCHINESS, grid: true, interactive: true,
    width: SKETCHY_CHART_DEFAULT_WIDTH_PX, height: SKETCHY_CHART_DEFAULT_HEIGHT_PX, class: undefined,
})
const uid: string = useId().replace(/:/g, '-')
const filterId: string = `brutal-sketch-filter-${uid}`
const plotClipId: string = `chart-plot-clip-${uid}`
const hatchId: string = `hatch-pattern-${uid}`
const titleId: string = `chart-title-${uid}`
const descriptionId: string = `chart-description-${uid}`
const { t, locale } = useLocale()
const chartAriaLabel: ComputedRef<string> = computed((): string => {
    if (props.type === 'line') return t('sketchyChart.lineAriaLabel')
    if (props.type === 'bar') return t('sketchyChart.barAriaLabel')
    return t('sketchyChart.pieAriaLabel')
})
const chartTitle: ComputedRef<string> = computed((): string => props.title?.trim() || chartAriaLabel.value)
const model: ComputedRef<ChartModel> = computed((): ChartModel => createChartModel(props.data, props.type))
const stateText: ComputedRef<string> = computed((): string => {
    if (model.value.state === 'invalid') return t('sketchyChart.invalidDataText')
    if (model.value.state === 'empty') return t('sketchyChart.emptyText')
    if (model.value.state === 'zero-total') return t('sketchyChart.zeroTotalText')
    return t('sketchyChart.dataCount', { count: model.value.items.length })
})
const READING_SEPARATOR = ' · '
const chartDescription: ComputedRef<string> = computed((): string => {
    const type = chartTitle.value === chartAriaLabel.value ? undefined : chartAriaLabel.value
    return [props.description?.trim(), type, stateText.value].filter(Boolean).join(READING_SEPARATOR)
})
const numberFormat: ComputedRef<Intl.NumberFormat> = computed((): Intl.NumberFormat =>
    new Intl.NumberFormat(locale.value.code ?? 'zh-CN', { maximumSignificantDigits: NUMBER_SIGNIFICANT_DIGITS }))
const scientificNumberFormats = computed(() => AXIS_SCIENTIFIC_PRECISIONS.map((maximumSignificantDigits) =>
    new Intl.NumberFormat(locale.value.code ?? 'zh-CN', { notation: 'scientific', maximumSignificantDigits }).format))
const percentageFormat = computed(() => createChartPercentageFormatter(locale.value.code ?? 'zh-CN'))
function formatValue(value: number): string {
    return props.valueFormatter ? props.valueFormatter(value) : numberFormat.value.format(value)
}
const readings: ComputedRef<ChartReading[]> = computed((): ChartReading[] => model.value.items.map((item: ChartDatum): ChartReading => {
    const percentage = item.percentage === undefined ? undefined : percentageFormat.value(item.percentage)
    return {
        ...item,
        formattedValue: item.valid ? formatValue(item.value) : t('sketchyChart.invalidValueText'),
        formattedPercentage: percentage?.text ?? t('sketchyChart.unavailablePercentage'),
        percentageUnits: percentage?.units,
        color: PIE_COLORS[item.index % PIE_COLORS.length]!,
    }
}))
const tableColumns = computed(() => props.type === 'pie' ? TABLE_COLUMNS : TABLE_COLUMNS.slice(0, 2))
const hasRoundingDifference: ComputedRef<boolean> = computed((): boolean => {
    if (props.type !== 'pie' || model.value.state !== 'ready') return false
    const total: number = readings.value.reduce((sum: number, item: ChartReading): number => sum + (item.percentageUnits ?? 0), 0)
    return total !== FULL_PERCENTAGE_UNITS
})
const processedData: ComputedRef<ChartDatum[]> = computed((): ChartDatum[] => model.value.state === 'ready' ? model.value.items : [])
const baseFrequency: ComputedRef<number> = computed((): number => props.sketchiness * BASE_FREQUENCY_FACTOR)
function safeDimension(value: number, fallback: number, padding: number): number {
    return Number.isFinite(value) && value > padding ? value : fallback
}
const graph: Ref<SVGSVGElement | null> = ref(null)
const labelProbe: Ref<SVGGElement | null> = ref(null)
const chartWidth: ComputedRef<number> = computed((): number => safeDimension(props.width, SKETCHY_CHART_DEFAULT_WIDTH_PX, CHART_PADDING.left + CHART_PADDING.right))
const chartHeight: ComputedRef<number> = computed((): number => safeDimension(props.height, SKETCHY_CHART_DEFAULT_HEIGHT_PX, CHART_PADDING.top + CHART_PADDING.bottom))
const renderedGraphWidth: Ref<number> = ref(0)
const graphScale: ComputedRef<number> = computed((): number => renderedGraphWidth.value > 0 ? renderedGraphWidth.value / chartWidth.value : 1)
const axisLabelFontSize: ComputedRef<number> = computed((): number => cartesianLabelFontSize(chartHeight.value, graphScale.value))
const layoutInput: ComputedRef<CartesianLayoutInput> = computed((): CartesianLayoutInput => ({
    type: props.type === 'bar' ? 'bar' : 'line',
    width: chartWidth.value,
    height: chartHeight.value,
    scale: graphScale.value,
    sketchiness: props.sketchiness,
    items: props.type === 'pie' ? [] : processedData.value,
    ticks: props.type === 'pie' || model.value.state !== 'ready' ? [] : createChartTicks(model.value, formatValue),
    formatNumber: numberFormat.value.format,
    scientificNumberFormats: scientificNumberFormats.value,
}))
const measuredLayout = shallowRef<{ input: CartesianLayoutInput; result: CartesianLayout }>()
const layout: ComputedRef<CartesianLayout> = computed((): CartesianLayout => measuredLayout.value?.input === layoutInput.value
    ? measuredLayout.value.result : createCartesianLayout(layoutInput.value))
const plotClip: ComputedRef<string | undefined> = computed(() => layout.value.clipBottom === undefined
    ? undefined : `url(#${plotClipId})`)
function dataToSvgX(index: number): number {
    return cartesianX(layout.value.plot, layoutInput.value.type, index, processedData.value.length)
}
function dataToSvgY(value: number): number {
    const { top, height } = layout.value.plot
    return top + chartYPosition(value, model.value) * height
}
const zeroY: ComputedRef<number> = computed((): number => dataToSvgY(0))
const linePath: ComputedRef<string> = computed((): string => processedData.value
    .map((item: ChartDatum, index: number): string => `${index === 0 ? 'M' : 'L'} ${dataToSvgX(index)} ${dataToSvgY(item.value)}`).join(' '))
const lineAreaPath: ComputedRef<string> = computed((): string => processedData.value.length === 0 ? '' :
    `${linePath.value} L ${dataToSvgX(processedData.value.length - 1)} ${zeroY.value} L ${dataToSvgX(0)} ${zeroY.value} Z`)
const barWidth: ComputedRef<number> = computed((): number => processedData.value.length === 0 ? 0 : layout.value.plot.width / processedData.value.length * (1 - BAR_GAP_RATIO))
function getBarX(index: number): number {
    return dataToSvgX(index) - barWidth.value / 2
}
const pieSlices: ComputedRef<Array<PieGeometry & { color: string }>> = computed((): Array<PieGeometry & { color: string }> =>
    createPieGeometry(model.value, chartWidth.value, chartHeight.value).map((slice: PieGeometry): PieGeometry & { color: string } => ({ ...slice, color: PIE_COLORS[slice.index % PIE_COLORS.length]! })))
const isEmpty: ComputedRef<boolean> = computed((): boolean => model.value.state !== 'ready')
const containerClasses: ComputedRef<string> = computed((): string => cn(sketchyChartVariants(), props.class))
const statusClasses: ComputedRef<string> = computed((): string => cn('rounded-brutal border-2 border-brutal bg-brutal-muted px-3 py-2 text-sm font-bold', FOCUS_RING_CLASSES))
const root: Ref<HTMLElement | null> = ref(null)
const explorer: Ref<HTMLElement | null> = ref(null)
const portalTarget: Ref<HTMLElement | undefined> = ref(undefined)
const explorerId: string = `chart-explorer-${uid}`
const instructionsId: string = `chart-instructions-${uid}`
const tooltipId: string = `chart-reading-${uid}`
const statusId: string = `chart-status-${uid}`
const chartMarkers = {
    hit: { 'data-chart-hit': '' },
    yTick: { 'data-chart-y-tick': '' },
    legend: { 'data-slot': 'pie-legend' },
    swatch: { 'data-slot': 'pie-legend-swatch' },
    tableTrigger: { 'data-chart-table-trigger': '' },
    active: { 'data-active': '' },
} satisfies Record<string, NativeElementAttributes>
const statusAttributes = {
    tabindex: 0,
    role: 'group',
    'data-chart-status': '',
    'aria-labelledby': titleId,
    'aria-describedby': statusId,
} satisfies NativeElementAttributes
const FIRST_INDEX: number = 0
const INDEX_STEP: number = 1
const FULL_TURN: number = Math.PI * 2
const PIE_TOP_ANGLE: number = -Math.PI / 2
const ANCHOR_RADIUS_RATIO: number = 0.75
const validReadings: ComputedRef<boolean> = computed((): boolean => model.value.state === 'ready' || model.value.state === 'zero-total')
const hasSlider = computed(() => validReadings.value && readings.value.length > INDEX_STEP)
function isPieFractionInSlice(fraction: number, slice: PieGeometry): boolean {
    const candidate: number = fraction < slice.startFraction ? fraction + 1 : fraction
    return candidate >= slice.startFraction && candidate < slice.endFraction
}
function hit(event: PointerEvent): number | null {
    const matrix: DOMMatrix | null | undefined = graph.value?.getScreenCTM()
    if (!matrix || !validReadings.value) return null
    const point: DOMPoint = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    if (props.type === 'pie') {
        const dx: number = point.x - chartWidth.value / 2
        const dy: number = point.y - chartHeight.value / 2
        const radius: number = Math.min(chartWidth.value, chartHeight.value) / 2 * PIE_RADIUS_RATIO
        if (Math.hypot(dx, dy) > radius) return null
        const fraction: number = ((Math.atan2(dy, dx) - PIE_TOP_ANGLE + FULL_TURN) % FULL_TURN) / FULL_TURN
        for (const slice of pieSlices.value) {
            if (isPieFractionInSlice(fraction, slice)) return slice.index
        }
        return null
    }
    return hitCartesianChart(layout.value.plot, props.type, processedData.value.length, point.x, point.y, graphScale.value)
}
const interaction: ReturnType<typeof useChartInteraction> = useChartInteraction({
    data: (): ChartDataItem[] => props.data, type: (): ChartType => props.type,
    enabled: (): boolean => props.interactive, valid: (): boolean => validReadings.value,
    root, explorer, hit, tooltip: (): HTMLElement | null => root.value?.ownerDocument.getElementById(tooltipId) ?? null,
})
const { activeIndex, explorerIndex, open: tooltipOpen } = interaction
const legend = ref<HTMLUListElement | null>(null)
const readingReference = computed(() => {
    if (activeIndex.value === null) return undefined
    if (interaction.origin.value === 'legend') return legend.value?.children[activeIndex.value]
    if (interaction.origin.value === 'explorer') {
        return explorer.value?.querySelector<HTMLElement>('[role="slider"], [data-chart-status]') ?? undefined
    }
    return undefined
})
const chartAttributes = computed(() => ({
    'data-chart-state': model.value.state,
    'data-active-index': activeIndex.value,
}) satisfies NativeElementAttributes)
const activeAttributes = (index: number) => activeIndex.value === index ? chartMarkers.active : undefined
const activeReading: ComputedRef<ChartReading | undefined> = computed((): ChartReading | undefined => activeIndex.value === null ? undefined : readings.value[activeIndex.value])
const tooltipReading: ComputedRef<TooltipReading | undefined> = computed((): TooltipReading | undefined => {
    const item: ChartReading | undefined = activeReading.value
    return item ? { index: item.index, label: item.label, value: item.value, formattedValue: item.formattedValue,
        percentage: item.percentage, formattedPercentage: item.percentage === undefined ? undefined : item.formattedPercentage } : undefined
})
const activeSlice: ComputedRef<PieGeometry | undefined> = computed((): PieGeometry | undefined => pieSlices.value.find((slice: PieGeometry): boolean => slice.index === activeIndex.value))
const anchorInGraph: ComputedRef<boolean> = computed((): boolean => activeReading.value !== undefined && (props.type !== 'pie' || activeSlice.value !== undefined))
const activePoint: ComputedRef<ChartPoint> = computed((): ChartPoint => {
    const item: ChartReading | undefined = activeReading.value
    if (!item) return { x: 0, y: 0 }
    if (props.type !== 'pie') return { x: dataToSvgX(item.index), y: dataToSvgY(item.value) }
    const slice: PieGeometry | undefined = activeSlice.value
    if (!slice) return { x: 0, y: 0 }
    const angle: number = (slice.startFraction + slice.endFraction) / 2 * FULL_TURN + PIE_TOP_ANGLE
    const radius: number = Math.min(chartWidth.value, chartHeight.value) / 2 * PIE_RADIUS_RATIO * ANCHOR_RADIUS_RATIO
    return { x: chartWidth.value / 2 + Math.cos(angle) * radius, y: chartHeight.value / 2 + Math.sin(angle) * radius }
})
const anchorStyle: ComputedRef<CSSProperties> = computed((): CSSProperties => ({ left: `${activePoint.value.x / chartWidth.value * PERCENTAGE_MULTIPLIER}%`, top: `${activePoint.value.y / chartHeight.value * PERCENTAGE_MULTIPLIER}%` }))
function readingParts(index: number): string[] {
    const item: ChartReading | undefined = readings.value[index]
    if (!item || !validReadings.value) return [stateText.value]
    return [item.label, item.formattedValue, props.type === 'pie' ? item.formattedPercentage : undefined,
        t('sketchyChart.positionText', { position: index + INDEX_STEP, count: readings.value.length })].filter((part): part is string => Boolean(part))
}
function readingText(index: number): string {
    return readingParts(index).join(READING_SEPARATOR)
}
const displayedReading = computed(() => validReadings.value
    ? readingParts(hasSlider.value ? explorerIndex.value : FIRST_INDEX)
    : [chartDescription.value])
let labelMeasureFrame: number | null = null
function scheduleLayoutMeasurement(): void {
    if (!labelProbe.value || labelMeasureFrame !== null) return
    labelMeasureFrame = requestAnimationFrame((): void => {
        labelMeasureFrame = null
        const probe: SVGGElement | null = labelProbe.value
        if (!probe || !graph.value?.getBoundingClientRect().width) return
        const input: CartesianLayoutInput = layoutInput.value
        measuredLayout.value = { input, result: measureCartesianLayout(input, probe) }
    })
}
watch(layoutInput, scheduleLayoutMeasurement, { flush: 'post' })
let graphResizeObserver: ResizeObserver | null = null
let chartFonts: FontFaceSet | null = null
onMounted((): void => {
    portalTarget.value = root.value?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]') ?? root.value?.ownerDocument.body
    const graphElement: SVGSVGElement | null = graph.value
    if (!graphElement) return
    const updateWidth = (): void => {
        renderedGraphWidth.value = graphElement.getBoundingClientRect().width
        scheduleLayoutMeasurement()
    }
    updateWidth()
    const ResizeObserverCtor = getResizeObserverCtor()
    if (ResizeObserverCtor) {
        graphResizeObserver = new ResizeObserverCtor(updateWidth)
        graphResizeObserver.observe(graphElement)
    }
    chartFonts = graphElement.ownerDocument.fonts ?? null
    chartFonts?.addEventListener('loadingdone', scheduleLayoutMeasurement)
    void chartFonts?.ready.then(scheduleLayoutMeasurement)
})
onBeforeUnmount((): void => {
    graphResizeObserver?.disconnect()
    graphResizeObserver = null
    chartFonts?.removeEventListener('loadingdone', scheduleLayoutMeasurement)
    chartFonts = null
    if (labelMeasureFrame !== null) cancelAnimationFrame(labelMeasureFrame)
    labelMeasureFrame = null
})
</script>

<template>
    <div ref="root" :class="containerClasses" v-bind="chartAttributes">
        <TooltipProvider :delay-duration="0">
        <TooltipRoot :open="tooltipOpen">
        <p :id="titleId" class="w-fit max-w-full rounded-brutal border-2 border-brutal bg-brutal-primary px-2 py-1 font-black leading-snug tracking-tight text-brutal-primary-foreground">{{ chartTitle }}</p>
        <p v-if="validReadings" :id="descriptionId" class="mt-2 text-sm font-medium text-brutal-muted-foreground leading-relaxed">{{ chartDescription }}</p>
        <div class="relative">
        <svg
            ref="graph"
            v-bind="chartMarkers.hit"
            role="img"
            :aria-labelledby="titleId"
            :aria-describedby="descriptionId"
            :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
            class="select-none"
            :class="isEmpty && type !== 'pie' ? 'sr-only' : 'mt-2 h-auto w-full overflow-visible'"
            @pointerenter="interaction.pointerEnter"
            @pointermove="interaction.pointerMove($event)"
            @pointerdown="interaction.pointerDown($event)"
            @pointerup="interaction.pointerUp($event)"
            @pointercancel="interaction.pointerCancel"
        >
            <title>{{ chartTitle }}</title>

            <defs>
                <clipPath v-if="layout.clipBottom !== undefined" :id="plotClipId">
                    <rect :width="chartWidth" :height="layout.clipBottom" />
                </clipPath>

                <!-- 手绘波动滤镜 -->
                <filter :id="filterId">
                    <feTurbulence
                        type="fractalNoise"
                        :baseFrequency="baseFrequency"
                        numOctaves="3"
                        result="noise"
                    />
                    <feDisplacementMap
                        in="SourceGraphic"
                        in2="noise"
                        :scale="sketchiness"
                        xChannelSelector="R"
                        yChannelSelector="G"
                    />
                </filter>

                <!-- 斜向条纹 Hatch Fill -->
                <pattern
                    :id="hatchId"
                    patternUnits="userSpaceOnUse"
                    :width="HATCH_TILE_SIZE"
                    :height="HATCH_TILE_SIZE"
                    patternTransform="rotate(45)"
                >
                    <rect :width="HATCH_TILE_SIZE" :height="HATCH_TILE_SIZE" fill="var(--brutal-secondary, #4ECDC4)" />
                    <line
                        x1="0"
                        y1="0"
                        x2="0"
                        :y2="HATCH_TILE_SIZE"
                        stroke="var(--brutal-border-color, #000000)"
                        stroke-width="2"
                    />
                </pattern>
            </defs>

            <!-- 背景网格线 -->
            <g v-if="!isEmpty && grid && type !== 'pie'" class="chart-grid">
                <line
                    v-for="tick in layout.ticks"
                    :key="'grid-' + tick.index"
                    :x1="layout.plot.left"
                    :y1="tick.y"
                    :x2="layout.plot.right"
                    :y2="tick.y"
                    stroke="var(--brutal-muted, #f3f4f6)"
                    stroke-width="1.5"
                    :stroke-dasharray="DASH_PATTERN"
                />
            </g>

            <!-- 坐标轴 -->
            <g v-if="!isEmpty && type !== 'pie'" :filter="`url(#${filterId})`" :clip-path="plotClip" class="chart-axes">
                <!-- Y 轴 -->
                <line
                    :x1="layout.plot.left"
                    :y1="layout.plot.top"
                    :x2="layout.plot.left"
                    :y2="layout.plot.bottom"
                    stroke="var(--brutal-border-color, #000000)"
                    :stroke-width="CHART_STROKE_WIDTH"
                />
                <!-- X 轴 -->
                <line
                    :x1="layout.plot.left"
                    :y1="zeroY"
                    :x2="layout.plot.right"
                    :y2="zeroY"
                    stroke="var(--brutal-border-color, #000000)"
                    :stroke-width="CHART_STROKE_WIDTH"
                />
            </g>

            <!-- 数据图形展示 -->
            <g :filter="`url(#${filterId})`" :clip-path="plotClip" class="chart-data">
                <!-- 1. 折线图 -->
                <template v-if="type === 'line' && processedData.length > 0">
                    <!-- 阴影填充区 -->
                    <path
                        :d="lineAreaPath"
                        :fill="`url(#${hatchId})`"
                        class="opacity-60"
                    />
                    <!-- 核心折线 -->
                    <path
                        :d="linePath"
                        fill="none"
                        stroke="var(--brutal-primary, #FF6B6B)"
                        stroke-width="4"
                    />
                    <!-- 折线拐点圆圈（Brutalist 粗黑边圆圈） -->
                    <circle
                        v-for="(d, i) in processedData"
                        :key="'dot-' + i"
                        :cx="dataToSvgX(i)"
                        :cy="dataToSvgY(d.value)"
                        :r="POINT_RADIUS"
                        fill="var(--brutal-accent, #FFE66D)"
                        stroke="var(--brutal-border-color, #000000)"
                        :stroke-width="POINT_STROKE_WIDTH"
                    />
                </template>

                <!-- 2. 柱状图 -->
                <template v-if="type === 'bar' && processedData.length > 0">
                    <g v-for="(d, i) in processedData" :key="'bar-' + i">
                        <!-- 柱体硬影子（Neobrutalist 偏移底色块） -->
                        <rect
                            :x="getBarX(i) + BAR_SHADOW_OFFSET"
                            :y="Math.min(zeroY, dataToSvgY(d.value)) + BAR_SHADOW_OFFSET"
                            :width="barWidth"
                            :height="Math.abs(zeroY - dataToSvgY(d.value))"
                            fill="var(--brutal-border-color, #000000)"
                        />
                        <!-- 柱体本体（Hatch 填充 + 粗黑边框） -->
                        <rect
                            :x="getBarX(i)"
                            :y="Math.min(zeroY, dataToSvgY(d.value))"
                            :width="barWidth"
                            :height="Math.abs(zeroY - dataToSvgY(d.value))"
                            :fill="`url(#${hatchId})`"
                            stroke="var(--brutal-border-color, #000000)"
                            :stroke-width="CHART_STROKE_WIDTH"
                        />
                    </g>
                </template>

                <!-- 3. 饼图 -->
                <template v-if="type === 'pie' && pieSlices.length > 0">
                    <g v-for="(slice, i) in pieSlices" :key="'pie-' + i">
                        <path
                            :d="slice.path"
                            :fill="slice.color"
                            stroke="var(--brutal-border-color, #000000)"
                            :stroke-width="CHART_STROKE_WIDTH"
                        />
                    </g>
                </template>
            </g>

            <!-- 坐标轴文本与刻度标签 -->
            <g v-if="!isEmpty && type !== 'pie'" fill="var(--brutal-fg, #000000)" :font-size="axisLabelFontSize" font-weight="bold">
                <g class="chart-labels" direction="ltr">
                    <!-- Y 轴刻度标签 -->
                    <text
                        v-for="tick in layout.ticks"
                        :key="'lbl-y-' + tick.index"
                        v-bind="chartMarkers.yTick"
                        :x="layout.axisLabelX"
                        :y="tick.y + layout.tickLabelOffset"
                        :visibility="tick.text ? undefined : 'hidden'"
                        text-anchor="end"
                    >
                        {{ tick.text }}
                    </text>

                    <!-- X 轴刻度标签 -->
                    <text
                        v-for="label in layout.categories"
                        :key="'lbl-x-' + label.index"
                        :x="label.x"
                        :y="layout.categoryLabelY"
                        v-bind="{ 'data-chart-category': label.index }"
                        :visibility="label.visible ? undefined : 'hidden'"
                        :text-anchor="label.anchor"
                    >
                        {{ label.visible ? label.text : '' }}
                    </text>
                    <g ref="labelProbe" visibility="hidden" aria-hidden="true" />
                </g>
            </g>

            <g v-if="isEmpty" :filter="`url(#${filterId})`" class="chart-empty-state">
                <circle
                    v-if="type === 'pie'"
                    :cx="chartWidth / 2"
                    :cy="chartHeight / 2"
                    :r="Math.min(chartWidth, chartHeight) / 2 * PIE_RADIUS_RATIO"
                    fill="var(--brutal-muted, #f3f4f6)"
                    stroke="var(--brutal-border-color, #000000)"
                    :stroke-width="CHART_STROKE_WIDTH"
                />
            </g>
            <g v-if="activeReading && anchorInGraph" aria-hidden="true" class="pointer-events-none" fill="none" stroke="currentColor" :stroke-width="CHART_STROKE_WIDTH">
                <circle v-if="type === 'line'" :cx="activePoint.x" :cy="activePoint.y" :r="POINT_RADIUS + CHART_STROKE_WIDTH" />
                <rect v-else-if="type === 'bar'" :x="getBarX(activeReading.index) - CHART_STROKE_WIDTH" :y="Math.min(zeroY, activePoint.y) - CHART_STROKE_WIDTH" :width="barWidth + CHART_STROKE_WIDTH * 2" :height="Math.abs(zeroY - activePoint.y) + CHART_STROKE_WIDTH * 2" />
                <path v-else-if="activeSlice" :d="activeSlice.path" :stroke-width="CHART_STROKE_WIDTH * 2" :stroke-dasharray="DASH_PATTERN" />
                <line v-if="type === 'bar' && activeReading.value === 0" :x1="getBarX(activeReading.index)" :x2="getBarX(activeReading.index) + barWidth" :y1="zeroY" :y2="zeroY" />
            </g>
        </svg>
        <TooltipTrigger v-if="interactive" :reference="readingReference" as-child>
            <span aria-hidden="true" tabindex="-1" class="absolute pointer-events-none" :style="anchorStyle" />
        </TooltipTrigger>
        </div>
        <div
            v-if="interactive || !validReadings" ref="explorer" class="relative mt-3 flex flex-col gap-2" v-bind="chartMarkers.hit"
            @focusin="interaction.explorerFocus" @focusout="interaction.explorerBlur"
            @keydown.capture="interaction.explorerKeydown" @pointerdown.capture="interaction.explorerPointerDown"
        >
            <template v-if="hasSlider">
                <p :id="explorerId" class="text-sm font-bold">{{ t('sketchyChart.browseData') }}</p>
                <p :id="instructionsId" class="text-sm text-brutal-muted-foreground pointer-coarse:sr-only">{{ t('sketchyChart.readingInstructions') }}</p>
            </template>
            <Slider
                v-if="hasSlider"
                :dir="type === 'pie' ? undefined : 'ltr'"
                :model-value="[explorerIndex]" :min="FIRST_INDEX" :max="readings.length - INDEX_STEP" :step="INDEX_STEP"
                :aria-labelledby="`${titleId} ${explorerId}`" :aria-describedby="instructionsId" :get-value-text="readingText"
                @update:model-value="interaction.explorerUpdate"
            />
            <div
                :id="validReadings ? undefined : descriptionId"
                v-bind="interactive && !hasSlider ? statusAttributes : undefined"
                :class="hasSlider ? 'font-mono text-sm' : statusClasses"
            >
                <span :id="statusId">
                    <template v-for="(part, index) in displayedReading" :key="index">
                        <template v-if="index">{{ READING_SEPARATOR }}</template>
                        <bdi>{{ part }}</bdi>
                    </template>
                </span>
            </div>
        </div>
        <TooltipContent
            v-if="tooltipOpen && tooltipReading" :id="tooltipId" :to="portalTarget" aria-hidden="true"
            hide-when-detached update-position-strategy="always" class="max-w-[min(24rem,calc(100vw-2rem))] break-words motion-reduce:animate-none motion-reduce:transition-none"
            @escape-key-down="interaction.escape" @pointer-down-outside="interaction.outside"
        >
            <slot name="tooltip" v-bind="tooltipReading">
                <p class="font-bold">{{ tooltipReading.label }}</p>
                <p dir="ltr">{{ tooltipReading.formattedValue }}<template v-if="type === 'pie'"> · {{ activeReading?.formattedPercentage }}</template></p>
            </slot>
        </TooltipContent>
        <ul
            v-if="type === 'pie' && readings.length > 0"
            ref="legend" v-bind="chartMarkers.legend"
            class="@container/chart-legend mt-4 grid grid-cols-2 gap-2"
        >
            <li
                v-for="slice in readings"
                :key="`pie-legend-${slice.index}`"
                v-bind="{ ...chartMarkers.hit, ...activeAttributes(slice.index) }"
                class="col-span-full flex min-w-0 items-center gap-2 text-sm font-bold @2xl/chart-legend:col-span-1 data-active:underline data-active:decoration-2"
                @pointerenter="interaction.pointerEnter"
                @pointermove="interaction.pointerMove($event, slice.index)"
                @pointerdown="interaction.pointerDown($event, slice.index)"
                @pointerup="interaction.pointerUp($event, slice.index)"
                @pointercancel="interaction.pointerCancel"
            >
                <span
                    v-bind="chartMarkers.swatch"
                    aria-hidden="true"
                    class="h-3 w-3 flex-none rounded-brutal border-2 border-brutal"
                    :style="{ backgroundColor: slice.color }"
                />
                <span class="flex min-w-0 flex-1 flex-wrap justify-between gap-x-2">
                    <span>{{ slice.label }}</span>
                    <bdi dir="ltr" class="font-mono">{{ slice.formattedValue }} ({{ slice.formattedPercentage }})</bdi>
                </span>
            </li>
        </ul>
        <p v-if="hasRoundingDifference" class="mt-2 text-sm text-brutal-muted-foreground">{{ t('sketchyChart.roundingText') }}</p>
        <CollapsibleRoot v-slot="{ open }" class="mt-4">
            <CollapsibleTrigger as-child>
                <Button v-bind="chartMarkers.tableTrigger" variant="outline" type="button">{{ open ? t('sketchyChart.hideTable') : t('sketchyChart.showTable') }}</Button>
            </CollapsibleTrigger>
            <CollapsibleContent class="mt-4">
                <Table>
                    <TableCaption>{{ t('sketchyChart.tableCaption', { title: chartTitle }) }}</TableCaption>
                    <TableHeader>
                        <TableRow>
                            <TableHead v-for="column in tableColumns" :key="column.field" scope="col">{{ t(column.title) }}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow v-for="item in readings" :key="item.index" v-bind="activeAttributes(item.index)" class="data-active:underline data-active:decoration-2">
                            <TableCell v-for="column in tableColumns" :key="column.field">
                                <bdi :dir="column.field === 'label' ? 'auto' : 'ltr'">{{ item[column.field] }}</bdi>
                            </TableCell>
                        </TableRow>
                        <TableRow v-if="readings.length === 0">
                            <TableCell :colspan="tableColumns.length">{{ stateText }}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </CollapsibleContent>
        </CollapsibleRoot>
        </TooltipRoot>
        </TooltipProvider>
    </div>
</template>

<style scoped>
@media (forced-colors: active) {
    svg {
        forced-color-adjust: none;
        color: CanvasText;
    }
    .chart-data, .chart-axes, .chart-empty-state {
        filter: none;
    }
    .chart-data path, .chart-data rect, .chart-data circle, .chart-empty-state circle {
        fill: Canvas;
        stroke: CanvasText;
    }
    .chart-axes line {
        stroke: CanvasText;
    }
    .chart-labels {
        fill: CanvasText;
    }
    .chart-grid line {
        stroke: GrayText;
    }
}
</style>
