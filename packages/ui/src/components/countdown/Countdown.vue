<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { cn } from '@/lib/utils'
import { getDocument, getWindow } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'
import Statistic from '../statistic/Statistic.vue'
import type { CountdownProps, CountdownEmits } from './types'
import { countdownVariants } from './countdown-variants'
import { parseCountdownTarget, formatCountdown, getCountdownFormatPrecision, MILLISECONDS_PER_SECOND } from './countdown-format'

const MILLISECOND_REFRESH_INTERVAL = 33

const props = withDefaults(defineProps<CountdownProps>(), {
    value: undefined,
    format: 'HH:mm:ss',
    title: undefined,
    prefix: undefined,
    suffix: undefined,
    placeholder: undefined,
    variant: 'default',
    size: 'default',
    class: undefined,
})

const emit = defineEmits<CountdownEmits>()

defineSlots<{
    title?: (props: { title?: string }) => unknown
    prefix?: (props: { prefix?: string }) => unknown
    suffix?: (props: { suffix?: string }) => unknown
    default?: (props: { remaining: number; formatted: string; isFinished: boolean; isReady: boolean }) => unknown
}>()

const { t } = useLocale()

const isMounted = ref(false)
let timerId: ReturnType<typeof setTimeout> | null = null

const targetTimestamp = computed(() => parseCountdownTarget(props.value))
const formatPrecision = computed(() => getCountdownFormatPrecision(props.format))

function clearTimer(): void {
    if (timerId !== null) {
        clearTimeout(timerId)
        timerId = null
    }
}

function calculateRemaining(): number {
    if (targetTimestamp.value === null) return 0
    return Math.max(0, targetTimestamp.value - Date.now())
}

const remaining = ref(0)
const isFinished = ref(false)

function scheduleTick(rem: number): void {
    const delay = formatPrecision.value === 'millisecond'
        ? Math.min(rem, MILLISECOND_REFRESH_INTERVAL)
        : (rem % MILLISECONDS_PER_SECOND) || MILLISECONDS_PER_SECOND
    timerId = setTimeout(tick, delay)
}

function tick(): void {
    if (targetTimestamp.value === null) {
        remaining.value = 0
        clearTimer()
        return
    }

    const rem = calculateRemaining()
    remaining.value = rem
    emit('change', rem)

    if (rem === 0) {
        clearTimer()
        if (!isFinished.value) {
            isFinished.value = true
            emit('finish')
        }
        return
    }

    scheduleTick(rem)
}

function restartCountdown(): void {
    clearTimer()

    if (targetTimestamp.value === null) {
        remaining.value = 0
        isFinished.value = false
        return
    }

    const rem = calculateRemaining()
    remaining.value = rem
    emit('change', rem)

    if (rem === 0) {
        if (!isFinished.value) {
            isFinished.value = true
            emit('finish')
        }
        return
    }

    isFinished.value = false
    if (isMounted.value) {
        scheduleTick(rem)
    }
}

function handleVisibilityChange(): void {
    const doc = getDocument()
    if (doc && doc.visibilityState === 'visible') {
        if (!isFinished.value && targetTimestamp.value !== null) {
            clearTimer()
            tick()
        }
    }
}

function handleWindowFocus(): void {
    if (!isFinished.value && targetTimestamp.value !== null) {
        clearTimer()
        tick()
    }
}

watch(targetTimestamp, () => {
    if (isMounted.value) restartCountdown()
})

watch(() => props.format, () => {
    if (isMounted.value && !isFinished.value && targetTimestamp.value !== null) {
        clearTimer()
        tick()
    }
})

onMounted(() => {
    isMounted.value = true
    if (targetTimestamp.value !== null) {
        const rem = calculateRemaining()
        remaining.value = rem
        if (rem === 0) {
            isFinished.value = true
            emit('finish')
        } else {
            isFinished.value = false
            scheduleTick(rem)
        }
    }
    getDocument()?.addEventListener('visibilitychange', handleVisibilityChange)
    getWindow()?.addEventListener('focus', handleWindowFocus)
})

onBeforeUnmount(() => {
    clearTimer()
    getDocument()?.removeEventListener('visibilitychange', handleVisibilityChange)
    getWindow()?.removeEventListener('focus', handleWindowFocus)
})

const formattedDisplay = computed(() => {
    if (!isMounted.value || targetTimestamp.value === null) {
        return props.placeholder ?? '-'
    }
    const displayTime = formatPrecision.value === 'second'
        ? Math.ceil(remaining.value / MILLISECONDS_PER_SECOND) * MILLISECONDS_PER_SECOND
        : remaining.value
    return formatCountdown(displayTime, props.format)
})

const classes = computed(() =>
    cn(countdownVariants({ variant: props.variant }), props.class)
)
</script>

<template>
    <div :class="classes" :aria-live="isFinished ? 'polite' : 'off'">
        <Statistic
            variant="default"
            :placeholder="formattedDisplay"
            :size="size"
        >
            <template v-if="title || $slots.title" #title>
                <slot name="title" :title="title">{{ title }}</slot>
            </template>
            <template v-if="prefix || $slots.prefix" #prefix>
                <slot name="prefix" :prefix="prefix">{{ prefix }}</slot>
            </template>
            <template #default>
                <slot
                    :remaining="remaining"
                    :formatted="formattedDisplay"
                    :is-finished="isFinished"
                    :is-ready="isMounted"
                >
                    {{ formattedDisplay }}
                </slot>
            </template>
            <template v-if="suffix || $slots.suffix" #suffix>
                <slot name="suffix" :suffix="suffix">{{ suffix }}</slot>
            </template>
        </Statistic>
        <span v-if="isFinished" class="sr-only" role="status">
            {{ t('countdown.finished') }}
        </span>
    </div>
</template>
