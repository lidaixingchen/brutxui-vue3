<script setup lang="ts">
import { computed, ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useCardActivation, cardActionClasses, type CardActionAttributes } from '@/lib/card-activation'
import Button from '../button/Button.vue'
import { brutalHoverLiftNoX, brutalPress, brutalVerticalPressTarget } from '@/lib/brutal-interaction-variants'
import { cardVariants } from './card-variants'

defineOptions({ inheritAttrs: false })

type CardVariantProps = VariantProps<typeof cardVariants>

interface CardProps extends /* @vue-ignore */ CardActionAttributes {
    variant?: NonNullable<CardVariantProps['variant']>
    padding?: NonNullable<CardVariantProps['padding']>
    /** 背景纹理：蓝图方格 / 半色调点阵，与底色叠加 */
    texture?: NonNullable<CardVariantProps['texture']>
    /** HUD 装饰形态：四角十字准星（纯装饰层） */
    deco?: NonNullable<CardVariantProps['deco']>
    interactive?: boolean
    /** 禁用卡片交互：不可聚焦、aria-disabled，且不触发 activate */
    disabled?: boolean
    class?: string
}

const props = withDefaults(defineProps<CardProps>(), {
    variant: 'default',
    padding: 'default',
    texture: undefined,
    deco: undefined,
    interactive: false,
    disabled: false,
    class: undefined,
})

const emit = defineEmits<{
    activate: [event: Event]
}>()

const isInteractive = computed(() => props.interactive || props.variant === 'interactive')

const surface = ref<HTMLElement | null>(null)
const { composite, surfaceAttrs, actionAttrs, listeners } = useCardActivation(surface, {
    interactive: () => isInteractive.value,
    disabled: () => props.disabled,
    activate: event => emit('activate', event),
})

const classes = computed(() =>
    cn(
        // 禁用时剥离 interactive 变体的交互样式（悬停/按压/手型），保持视觉禁用
        cardVariants({
            variant: props.disabled && props.variant === 'interactive' ? 'default' : props.variant,
            padding: props.padding,
            texture: props.texture,
            deco: props.deco,
        }),
        composite.value && 'relative isolate',
        isInteractive.value && !props.disabled && !composite.value && FOCUS_RING_CLASSES,
        props.interactive && !props.disabled && props.variant !== 'interactive' &&
            ['cursor-pointer', brutalHoverLiftNoX, brutalPress, brutalVerticalPressTarget],
        props.class
    )
)
</script>

<template>
    <div ref="surface" v-bind="surfaceAttrs($attrs)" :class="classes" v-on="listeners">
        <Button
            v-if="composite"
            data-slot="card-primary-action"
            type="button"
            variant="link"
            :disabled="props.disabled"
            :class="cardActionClasses"
            v-bind="actionAttrs($attrs)"
        />
        <slot />
    </div>
</template>
