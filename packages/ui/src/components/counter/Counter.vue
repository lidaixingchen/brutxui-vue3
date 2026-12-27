<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, type Component, type CSSProperties } from 'vue';
import { type VariantProps } from 'class-variance-authority';
import { optionalSlotElement } from '@/lib/slot-utils';
import { MetricValue } from '@/lib/metric-value';
import type { TextElementAttributes } from '@/lib/native-element-attributes';
import { cn } from '@/lib/utils';
import { requestAnimationFrame, cancelAnimationFrame } from '@/lib/env';
import { useReducedMotion } from '@/composables/useReducedMotion';
import { counterVariants } from './counter-variants';

const DEFAULT_COUNTER_DURATION = 2000
const MAX_FIXED_DECIMALS = 100

type CounterVariantProps = VariantProps<typeof counterVariants>;

interface CounterProps extends /* @vue-ignore */ TextElementAttributes {
    to: number;
    from?: number;
    duration?: number;
    decimals?: number;
    decimalSeparator?: string;
    prefix?: string;
    suffix?: string;
    prefixComponent?: Component;
    suffixComponent?: Component;
    animatePrefix?: boolean;
    animateSuffix?: boolean;
    separator?: string;
    easing?: 'linear' | 'ease-out' | 'ease-in-out';
    autoStart?: boolean;
    variant?: NonNullable<CounterVariantProps['variant']>;
    size?: NonNullable<CounterVariantProps['size']>;
    title?: string;
    card?: boolean;
    valueStyle?: CSSProperties;
    class?: string;
}

const props = withDefaults(defineProps<CounterProps>(), {
    from: 0,
    duration: DEFAULT_COUNTER_DURATION,
    decimals: 0,
    decimalSeparator: '.',
    prefix: '',
    suffix: '',
    prefixComponent: undefined,
    suffixComponent: undefined,
    animatePrefix: true,
    animateSuffix: true,
    separator: ',',
    easing: 'ease-out',
    autoStart: true,
    variant: 'default',
    size: 'md',
    title: undefined,
    card: false,
    valueStyle: undefined,
    class: undefined,
});

const emit = defineEmits<{
    complete: [];
}>();

const Title = optionalSlotElement('span')
const duration = computed(() => props.duration > 0 ? props.duration : DEFAULT_COUNTER_DURATION)
const prefersReducedMotion = useReducedMotion()
const current = ref(props.from);
const isAnimating = ref(false);
let rafId: number | null = null;
let startTime: number | null = null;

function easingFn(t: number): number {
    if (props.easing === 'linear') return t;
    if (props.easing === 'ease-out') return 1 - Math.pow(1 - t, 3);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function formatGroups(val: number): string[] {
    const precision = Math.min(MAX_FIXED_DECIMALS, Math.max(0, props.decimals))
    const [int, dec] = val.toFixed(precision).split('.')
    const groups = int.split(/\B(?=(?:\d{3})+(?!\d))/g)
    return groups.map((group, index) => {
        if (index < groups.length - 1) return group + props.separator
        return dec === undefined ? group : group + props.decimalSeparator + dec
    })
}

function animate(ts: number) {
    if (startTime === null) startTime = ts;
    const elapsed = ts - startTime;
    const progress = Math.min(elapsed / duration.value, 1);
    const eased = easingFn(progress);
    current.value = props.from + (props.to - props.from) * eased;

    if (progress < 1) {
        rafId = requestAnimationFrame(animate);
    } else {
        rafId = null;
        isAnimating.value = false;
        current.value = props.to;
        emit('complete');
    }
}

function play() {
    stop();
    startTime = null;

    if (prefersReducedMotion.value) {
        current.value = props.to;
        emit('complete');
        return;
    }

    isAnimating.value = true;
    current.value = props.from;
    rafId = requestAnimationFrame(animate);
}

function stop() {
    if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
    isAnimating.value = false;
}

watch(prefersReducedMotion, reduced => {
    if (reduced && isAnimating.value) play();
});

defineExpose({ play, stop });

onMounted(() => {
    if (props.autoStart) play();
});

onBeforeUnmount(stop);

watch(() => [props.to, props.from] as const, () => {
    if (props.autoStart) {
        play();
    } else {
        stop();
        current.value = props.from;
    }
});

watch(duration, (newDuration, oldDuration) => {
    if (startTime === null || rafId === null) return;
    const now = performance.now();
    const elapsed = now - startTime;
    const oldProgress = Math.min(elapsed / oldDuration, 1);
    startTime = now - oldProgress * newDuration;
});

const groups = computed(() => formatGroups(current.value))
const formattedCurrent = computed(() => groups.value.join(''));

const finalNumber = computed(() => formatGroups(props.to).join(''));

// 动画期间预留较长一端的空间，静止时按当前读数排版。
const measuredNumber = computed(() => {
    if (!isAnimating.value) return formattedCurrent.value;
    const start = formatGroups(props.from).join('');
    return start.length > finalNumber.value.length ? start : finalNumber.value;
});

const measure = computed(() => `${props.prefix}${measuredNumber.value}${props.suffix}`)
const classes = computed(() =>
    cn(counterVariants({ variant: props.variant, size: props.size }))
)
const inlineValueClasses = computed(() => cn(classes.value, props.class))
const inlineClasses = 'inline-flex min-w-0 max-w-full'
const containerClasses = computed(() =>
    cn(
        'flex min-w-0 max-w-full flex-col',
        props.card && 'rounded-brutal border-3 border-brutal bg-brutal-bg p-4 shadow-brutal',
        props.class,
    )
)

const titleClasses = 'mb-2 text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase wrap-anywhere'
</script>

<template>
    <span :class="card || title || $slots.title ? containerClasses : inlineClasses">
        <Title v-if="title || $slots.title" :class="titleClasses">
            <slot name="title">{{ title }}</slot>
        </Title>
        <span
            dir="ltr"
            :class="card || title || $slots.title ? classes : inlineValueClasses"
            :style="valueStyle"
            :aria-live="isAnimating ? 'off' : 'polite'"
            aria-atomic="true"
        >
            <span v-if="isAnimating" class="sr-only select-none">{{ prefix }}{{ finalNumber }}{{ suffix }}</span>
            <MetricValue :measure="measure" :groups="groups" :animating="isAnimating">
                <template #prefix>
                    <span v-if="animatePrefix && prefixComponent" class="inline-flex max-w-full">
                        <component :is="prefixComponent" />
                    </span>
                    <span v-else-if="prefix">{{ prefix }}</span>
                </template>
                <template #suffix>
                    <span v-if="animateSuffix && suffixComponent" class="inline-flex max-w-full">
                        <component :is="suffixComponent" />
                    </span>
                    <span v-else-if="suffix">{{ suffix }}</span>
                </template>
            </MetricValue>
        </span>
    </span>
</template>
