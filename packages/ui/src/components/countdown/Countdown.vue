<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { cn } from '@/lib/utils'
import { getDocument, getWindow } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'
import Statistic from '../statistic/Statistic.vue'
import type { CountdownProps, CountdownEmits } from './types'
import { countdownVariants } from './countdown-variants'
import { createCountdownFormatter, DEFAULT_COUNTDOWN_FORMAT, MILLISECONDS_PER_SECOND, parseCountdownTarget } from './countdown-format'

const MILLISECOND_REFRESH_INTERVAL = 33

const props = withDefaults(defineProps<CountdownProps>(), {
    value: undefined,
    format: DEFAULT_COUNTDOWN_FORMAT,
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
const formatter = computed(() => createCountdownFormatter(props.format))
const remaining = ref(0)
const isFinished = ref(false)

function clearTimer() {
    if (timerId !== null) {
        clearTimeout(timerId)
        timerId = null
    }
}

function refresh(emitChange = true) {
    clearTimer()
    const target = targetTimestamp.value
    if (target === null) {
        remaining.value = 0
        isFinished.value = false
        return
    }

    const milliseconds = Math.max(0, target - Date.now())
    remaining.value = milliseconds
    if (emitChange) emit('change', milliseconds)

    if (milliseconds === 0) {
        if (!isFinished.value) {
            isFinished.value = true
            emit('finish')
        }
        return
    }

    isFinished.value = false
    const delay = formatter.value.precision === 'millisecond'
        ? Math.min(milliseconds, MILLISECOND_REFRESH_INTERVAL)
        : milliseconds % MILLISECONDS_PER_SECOND || MILLISECONDS_PER_SECOND
    timerId = setTimeout(refresh, delay)
}

function resume() {
    if (!isFinished.value && targetTimestamp.value !== null) refresh()
}

function handleVisibilityChange() {
    if (getDocument()?.visibilityState === 'visible') resume()
}

watch([targetTimestamp, () => props.format], ([target], [previous]) => {
    if (isMounted.value && (target !== previous || !isFinished.value)) refresh()
})

onMounted(() => {
    isMounted.value = true
    refresh(false)
    getDocument()?.addEventListener('visibilitychange', handleVisibilityChange)
    getWindow()?.addEventListener('focus', resume)
})

onBeforeUnmount(() => {
    clearTimer()
    getDocument()?.removeEventListener('visibilitychange', handleVisibilityChange)
    getWindow()?.removeEventListener('focus', resume)
})

const groups = computed(() => {
    if (!isMounted.value || targetTimestamp.value === null) {
        return [props.placeholder ?? '-']
    }
    const displayTime = formatter.value.precision === 'second'
        ? Math.ceil(remaining.value / MILLISECONDS_PER_SECOND) * MILLISECONDS_PER_SECOND
        : remaining.value
    return formatter.value.parts(displayTime)
})
const formattedDisplay = computed(() => groups.value.join(''))

// 带单位的短语优先整体换行，单个时钟过宽时才在时间单位之间换行。
const phrases = computed(() => {
    const lines: string[][] = []
    let phrase: string[] = []
    for (const group of groups.value) {
        phrase.push(group)
        if (/\s$/.test(group)) {
            lines.push(phrase)
            phrase = []
        }
    }
    if (phrase.length) lines.push(phrase)
    return lines
})

const classes = computed(() =>
    cn(countdownVariants({ variant: props.variant }), props.class)
)
</script>

<template>
    <div :class="classes">
        <div role="timer" aria-live="off" class="min-w-0">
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
                        <span
                            v-for="(phrase, phraseIndex) in phrases"
                            :key="phraseIndex"
                            class="inline-block max-w-full whitespace-pre-wrap"
                        ><template v-for="(group, index) in phrase" :key="index"><wbr v-if="index">{{ group }}</template></span>
                    </slot>
                </template>
                <template v-if="suffix || $slots.suffix" #suffix>
                    <slot name="suffix" :suffix="suffix">{{ suffix }}</slot>
                </template>
            </Statistic>
        </div>
        <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {{ isFinished ? t('countdown.finished') : '' }}
        </span>
    </div>
</template>
