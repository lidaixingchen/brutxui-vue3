<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUp, ArrowDown } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { optionalSlotElement } from '@/lib/slot-utils'
import { MetricValue } from '@/lib/metric-value'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import type { StatisticProps, StatisticValue } from './types'
import {
    statisticVariants,
    statisticTitleVariants,
    statisticContentVariants,
    statisticValueVariants,
    statisticTrendVariants,
} from './statistic-variants'
import { formatStatisticGroups } from './statistic-format'

const props = withDefaults(defineProps<StatisticProps>(), {
    value: undefined,
    title: undefined,
    prefix: undefined,
    suffix: undefined,
    precision: undefined,
    decimalSeparator: undefined,
    groupSeparator: undefined,
    formatter: undefined,
    placeholder: undefined,
    trend: undefined,
    trendPlacement: 'end',
    variant: 'default',
    size: 'default',
    locale: undefined,
    class: undefined,
})

defineSlots<{
    title?: (props: { title?: string }) => unknown
    prefix?: (props: { prefix?: string }) => unknown
    suffix?: (props: { suffix?: string }) => unknown
    trend?: (props: { trend: 'up' | 'down'; label: string }) => unknown
    default?: (props: { value: StatisticValue; formattedValue: string }) => unknown
}>()

const Title = optionalSlotElement('div')
const Unit = optionalSlotElement('span')
const { locale: currentLocale, t } = useLocale()

const resolvedLocale = computed(() => {
    if (props.locale) return props.locale
    if (currentLocale.value.code) return currentLocale.value.code
    return 'zh-CN'
})

const resolvedPlaceholder = computed(() => props.placeholder ?? '-')

const groups = computed(() => {
    if (props.formatter) {
        return [props.formatter(props.value)]
    }
    return formatStatisticGroups(props.value, {
        locale: resolvedLocale.value,
        precision: props.precision,
        decimalSeparator: props.decimalSeparator,
        groupSeparator: props.groupSeparator,
        placeholder: resolvedPlaceholder.value,
    })
})

const formattedValue = computed(() => groups.value.join(''))

const trendLabel = computed(() => {
    if (props.trend === 'up') return t('statistic.up')
    if (props.trend === 'down') return t('statistic.down')
    return ''
})

const trendIcon = computed(() => (props.trend === 'up' ? ArrowUp : ArrowDown))

const iconSize = computed(() => {
    if (props.size === 'sm') return 'sm'
    if (props.size === 'lg') return 'lg'
    return 'md'
})

const classes = computed(() =>
    cn(statisticVariants({ variant: props.variant }), props.class)
)

const titleClasses = computed(() =>
    cn(statisticTitleVariants({ size: props.size }))
)

const contentClasses = computed(() =>
    cn(statisticContentVariants({ size: props.size }))
)

const valueClasses = computed(() =>
    cn(statisticValueVariants({ size: props.size }))
)

const trendClasses = computed(() =>
    cn(statisticTrendVariants({ trend: props.trend, size: props.size }))
)

const trendIconClasses = computed(() =>
    cn(iconSizeVariants({ size: iconSize.value }), 'stroke-[3]')
)

const unitClasses = computed(() =>
    cn('min-w-0 max-w-1/4 shrink-0 font-bold text-brutal-muted-foreground wrap-anywhere', props.size === 'sm' ? 'text-sm' : props.size === 'lg' ? 'text-xl' : 'text-base')
)
</script>

<template>
    <div :class="classes">
        <Title v-if="title || $slots.title" :class="titleClasses">
            <slot name="title" :title="title">{{ title }}</slot>
        </Title>
        <div class="statistic-content-viewport w-full min-w-0">
            <div :class="contentClasses">
                <Unit v-if="prefix || $slots.prefix" :class="unitClasses">
                    <slot name="prefix" :prefix="prefix">{{ prefix }}</slot>
                </Unit>
                <span v-if="trend && trendPlacement === 'start'" :class="trendClasses">
                    <slot name="trend" :trend="trend" :label="trendLabel">
                        <component :is="trendIcon" :class="trendIconClasses" aria-hidden="true" />
                        <span class="sr-only">{{ trendLabel }}</span>
                    </slot>
                </span>
                <MetricValue :class="valueClasses" :groups="groups">
                    <template v-if="$slots.default" #default>
                        <slot :value="value" :formatted-value="formattedValue" />
                    </template>
                </MetricValue>
                <span v-if="trend && trendPlacement === 'end'" class="self-baseline-last" :class="trendClasses">
                    <slot name="trend" :trend="trend" :label="trendLabel">
                        <component :is="trendIcon" :class="trendIconClasses" aria-hidden="true" />
                        <span class="sr-only">{{ trendLabel }}</span>
                    </slot>
                </span>
                <Unit v-if="suffix || $slots.suffix" class="self-baseline-last" :class="unitClasses">
                    <slot name="suffix" :suffix="suffix">{{ suffix }}</slot>
                </Unit>
            </div>
        </div>
    </div>
</template>
