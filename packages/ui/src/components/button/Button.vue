<script setup lang="ts">
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, onUpdated, ref, watch, type ButtonHTMLAttributes } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { Loader2 } from '@lucide/vue'
import { Primitive } from 'reka-ui'
import { buttonBusyIconClasses, buttonChildLoaderVariants, buttonVariants } from './button-variants'
import { type ButtonFlair } from './shared-button-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '@/lib/defaults'
import { useGlitchEffect, type GlitchTrigger } from '@/composables/useGlitchEffect'
import { getMutationObserverCtor } from '@/lib/env'

type ButtonVariantProps = VariantProps<typeof buttonVariants>
type ButtonGlitchSpeed = NonNullable<ButtonVariantProps['glitchSpeed']>
type ButtonGlitchDirection = NonNullable<ButtonVariantProps['glitchDirection']>

interface ButtonProps extends /* @vue-ignore */ Omit<ButtonHTMLAttributes, 'class' | 'disabled' | 'type'> {
    /** 按钮的主视觉变体，控制配色和交互状态样式 */
    variant?: NonNullable<ButtonVariantProps['variant']>
    /** 文字按钮的最小高度和内边距。`icon` 用于方形图标按钮。 */
    size?: NonNullable<ButtonVariantProps['size']>
    /** 装饰形态：多层彩虹投影 / 警戒斜纹 / 票据撕口，与色系变体正交 */
    flair?: ButtonFlair
    /** 将按钮属性、样式和交互行为合并到唯一子元素上 */
    asChild?: boolean
    /** 原生按钮类型；不传时由原生 `button` 的默认行为决定 */
    type?: 'button' | 'submit' | 'reset'
    /** 显示加载图标并将按钮置为禁用状态 */
    loading?: boolean
    /** 禁止按钮的常规用户交互 */
    disabled?: boolean
    /** 加载中显示的等待文本，作为默认插槽的回退内容；仅在 `type="submit"` 且 `loading` 时生效，未传入时回退到 i18n 默认值；提供插槽内容时优先显示插槽 */
    pendingText?: string
    /** 按钮是否处于按下状态（切换按钮） */
    pressed?: boolean
    /** 按钮控制的内容是否展开 */
    expanded?: boolean
    /** 是否启用故障撕裂视觉效果 */
    effect?: 'none' | 'glitch'
    /** 故障效果的触发方式；仅在 `effect="glitch"` 时生效 */
    glitchTrigger?: GlitchTrigger
    /** 自动播放故障效果时的触发间隔，单位为毫秒 */
    glitchInterval?: number
    /** 故障动画的播放速度 */
    glitchSpeed?: ButtonGlitchSpeed
    /** 故障动画的撕裂方向 */
    glitchDirection?: ButtonGlitchDirection
    class?: string
}

const props = withDefaults(defineProps<ButtonProps>(), {
    variant: 'default',
    size: 'default',
    flair: 'none',
    asChild: false,
    type: undefined,
    loading: false,
    disabled: false,
    pendingText: undefined,
    pressed: undefined,
    expanded: undefined,
    effect: 'none',
    glitchTrigger: 'hover',
    glitchInterval: DEFAULT_AUTOPLAY_INTERVAL_MS,
    glitchSpeed: 'medium',
    glitchDirection: 'horizontal',
    class: undefined,
})

const { t } = useLocale()

const isDisabled = computed(() => props.disabled || props.loading)
const effectEnabled = computed(() => props.effect === 'glitch')

const {
    isGlitching,
    onMouseEnter,
    onMouseLeave,
    onClick,
    play,
    stop,
} = useGlitchEffect({
    trigger: () => props.glitchTrigger,
    interval: () => props.glitchInterval,
    disabled: isDisabled,
    enabled: effectEnabled,
})

const classes = computed(() =>
    cn(
        buttonVariants({
            variant: props.variant,
            size: props.size,
            flair: props.flair,
            effect: props.effect,
            // 仅 glitch 按钮携带 glitchSpeed/glitchDirection 类，普通按钮零污染
            ...(props.effect === 'glitch'
                ? {
                      glitchSpeed: props.glitchSpeed,
                      glitchDirection: props.glitchDirection,
                  }
                : {}),
        }),
        props.effect === 'glitch' && isGlitching.value ? 'is-glitching' : '',
        props.asChild && 'text-center text-balance',
        props.asChild && isDisabled.value && 'pointer-events-none opacity-50',
        props.asChild && props.loading && buttonChildLoaderVariants({ size: props.size }),
        props.loading && props.size === 'icon' && buttonBusyIconClasses,
        props.class,
    )
)

const BUTTON_SIZE_TO_ICON: Record<NonNullable<ButtonVariantProps['size']>, IconSize> = {
    sm: 'sm',
    default: 'md',
    lg: 'lg',
    xl: 'xl',
    icon: 'md',
}

const loaderClasses = computed(() =>
    cn(iconSizeVariants({ size: BUTTON_SIZE_TO_ICON[props.size] }), 'shrink-0 animate-spin motion-reduce:animate-none')
)

const resolvedPendingText = computed(() => props.pendingText ?? t('submitButton.submitting'))

const showPendingText = computed(() =>
    props.type === 'submit' && props.loading && !!resolvedPendingText.value
)

function handleMouseEnter() {
    if (props.effect === 'glitch') onMouseEnter()
}

function handleMouseLeave() {
    if (props.effect === 'glitch') onMouseLeave()
}

function guardClick(event: MouseEvent) {
    // 在捕获阶段阻止合并到同一元素上的点击监听器。
    event.preventDefault()
    event.stopImmediatePropagation()
}

function handleClick() {
    if (props.effect === 'glitch') onClick()
}

const nativeAttrs = computed(() => ({
    type: props.type,
    disabled: props.asChild ? undefined : isDisabled.value,
    'aria-disabled': props.asChild && isDisabled.value ? true : undefined,
    'aria-busy': props.loading || undefined,
    'aria-pressed': props.pressed,
    'aria-expanded': props.expanded,
    onClickCapture: props.asChild && isDisabled.value ? guardClick : undefined,
    onMouseenter: handleMouseEnter,
    onMouseleave: handleMouseLeave,
    onClick: handleClick,
}) satisfies NativeElementAttributes<ButtonHTMLAttributes>)

const rootEl = ref<{ $el: HTMLElement | null } | null>(null)
let textObserver: MutationObserver | null = null

function syncButtonText() {
    const el = rootEl.value?.$el
    if (!(el instanceof HTMLElement)) return
    if (!effectEnabled.value) {
        el.removeAttribute('data-text')
        return
    }
    const text = el.textContent?.trim() ?? ''
    if (el.getAttribute('data-text') !== text) el.setAttribute('data-text', text)
}

function releaseTextObserver() {
    textObserver?.disconnect()
    textObserver = null
}

function connectTextObserver() {
    const MutationObserverCtor = getMutationObserverCtor()
    if (!effectEnabled.value || textObserver || !MutationObserverCtor) return
    const el = rootEl.value?.$el
    if (!(el instanceof HTMLElement)) return
    textObserver = new MutationObserverCtor(syncButtonText)
    textObserver.observe(el, { characterData: true, childList: true, subtree: true })
}

onMounted(() => {
    syncButtonText()
    connectTextObserver()
})
onUpdated(() => {
    syncButtonText()
    connectTextObserver()
})
onActivated(() => {
    syncButtonText()
    connectTextObserver()
})
onDeactivated(releaseTextObserver)
onBeforeUnmount(releaseTextObserver)

watch(effectEnabled, enabled => {
    if (enabled) {
        syncButtonText()
        connectTextObserver()
    } else {
        releaseTextObserver()
        syncButtonText()
    }
})

/** 手动激活故障动画；仅在 `effect="glitch"` 时调用效果控制方法。 */
function playButtonEffect() {
    if (effectEnabled.value) play()
}

/** 关闭当前故障动画状态。 */
function stopButtonEffect() {
    stop()
}

defineExpose({
    play: playButtonEffect,
    stop: stopButtonEffect,
})
</script>

<template>
    <Primitive
        ref="rootEl"
        :as="asChild ? undefined : 'button'"
        :as-child="asChild"
        :class="classes"
        v-bind="nativeAttrs"
    >
        <Loader2 v-if="loading && !asChild" v-bind="{ 'data-slot': 'button-loader' }" :class="loaderClasses" aria-hidden="true" />
        <slot>
            <template v-if="showPendingText">{{ resolvedPendingText }}</template>
        </slot>
    </Primitive>
</template>

<style scoped>
/* 指针交互时由前景层绘制重影，后景层保留原始点击范围。 */
.glitch-button:not([aria-busy="true"])::before,
.glitch-button:not(:hover, :active)::after {
    display: none;
    content: attr(data-text) / '';
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: transparent;
    clip-path: inset(0 0 0 0);
    pointer-events: none;
}

.glitch-button.is-glitching::before,
.glitch-button.is-glitching:not(:hover, :active)::after {
    display: block;
}

.glitch-button.is-glitching.glitch-horizontal::before {
    left: 2px;
    text-shadow: -2px 0 var(--brutal-destructive, #EF476F);
    animation: glitch-anim-1 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-horizontal:not(:hover, :active)::after {
    left: -2px;
    text-shadow: -2px 0 var(--brutal-info, #4A90D9);
    animation: glitch-anim-2 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-vertical::before {
    top: 2px;
    text-shadow: 0 -2px var(--brutal-destructive, #EF476F);
    animation: glitch-anim-vertical-1 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-vertical:not(:hover, :active)::after {
    top: -2px;
    text-shadow: 0 -2px var(--brutal-info, #4A90D9);
    animation: glitch-anim-vertical-2 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-both::before {
    left: 2px;
    text-shadow: -2px 0 var(--brutal-destructive, #EF476F);
    animation: glitch-anim-1 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-both:not(:hover, :active)::after {
    top: -2px;
    text-shadow: 0 -2px var(--brutal-info, #4A90D9);
    animation: glitch-anim-vertical-2 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-horizontal {
    animation: glitch-skew-x var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-button.is-glitching.glitch-vertical {
    animation: glitch-skew-y var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

@keyframes glitch-skew-x {
    0% {
        transform: skew(-2deg);
    }
    20% {
        transform: skew(3deg);
    }
    40% {
        transform: skew(-1deg);
    }
    60% {
        transform: skew(2deg);
    }
    80% {
        transform: skew(-3deg);
    }
    100% {
        transform: skew(1deg);
    }
}

@keyframes glitch-skew-y {
    0% {
        transform: skewY(-2deg);
    }
    20% {
        transform: skewY(3deg);
    }
    40% {
        transform: skewY(-1deg);
    }
    60% {
        transform: skewY(2deg);
    }
    80% {
        transform: skewY(-3deg);
    }
    100% {
        transform: skewY(1deg);
    }
}

@keyframes glitch-anim-1 {
    0% {
        clip-path: inset(20% 0 30% 0);
        transform: translate(-2px, 2px);
    }
    20% {
        clip-path: inset(60% 0 10% 0);
        transform: translate(2px, -2px);
    }
    40% {
        clip-path: inset(40% 0 40% 0);
        transform: translate(-2px, 1px);
    }
    60% {
        clip-path: inset(80% 0 5% 0);
        transform: translate(2px, -1px);
    }
    80% {
        clip-path: inset(10% 0 70% 0);
        transform: translate(-1px, 2px);
    }
    100% {
        clip-path: inset(50% 0 20% 0);
        transform: translate(1px, -2px);
    }
}

@keyframes glitch-anim-2 {
    0% {
        clip-path: inset(10% 0 60% 0);
        transform: translate(2px, -1px);
    }
    20% {
        clip-path: inset(70% 0 15% 0);
        transform: translate(-2px, 2px);
    }
    40% {
        clip-path: inset(30% 0 50% 0);
        transform: translate(2px, 1px);
    }
    60% {
        clip-path: inset(5% 0 80% 0);
        transform: translate(-2px, -2px);
    }
    80% {
        clip-path: inset(60% 0 20% 0);
        transform: translate(1px, 2px);
    }
    100% {
        clip-path: inset(25% 0 55% 0);
        transform: translate(-1px, -1px);
    }
}

@keyframes glitch-anim-vertical-1 {
    0% {
        clip-path: inset(0 20% 0 30%);
        transform: translate(2px, -2px);
    }
    25% {
        clip-path: inset(0 60% 0 10%);
        transform: translate(-2px, 2px);
    }
    50% {
        clip-path: inset(0 40% 0 40%);
        transform: translate(1px, -2px);
    }
    75% {
        clip-path: inset(0 10% 0 70%);
        transform: translate(-1px, 2px);
    }
    100% {
        clip-path: inset(0 50% 0 20%);
        transform: translate(2px, -1px);
    }
}

@keyframes glitch-anim-vertical-2 {
    0% {
        clip-path: inset(0 10% 0 60%);
        transform: translate(-2px, 1px);
    }
    25% {
        clip-path: inset(0 70% 0 15%);
        transform: translate(2px, -2px);
    }
    50% {
        clip-path: inset(0 30% 0 50%);
        transform: translate(-1px, 2px);
    }
    75% {
        clip-path: inset(0 5% 0 80%);
        transform: translate(1px, -2px);
    }
    100% {
        clip-path: inset(0 25% 0 55%);
        transform: translate(-2px, 1px);
    }
}

@media (prefers-reduced-motion: reduce) {
    .glitch-button,
    .glitch-button::before,
    .glitch-button::after {
        animation: none !important;
    }
}
</style>
