<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ClassValue } from 'clsx'
import { useLocale } from '@/composables/useLocale'
import { ImageFeedback } from '@/lib/image-feedback'
import { useImageRequest } from '@/lib/image-request'
import { optionalSlotElement } from '@/lib/slot-utils'
import { cn } from '@/lib/utils'
import { imageCardVariants, imageCardImageVariants, imageCardFooterVariants } from './image-card-variants'

type ImageCardAspect = '4/3' | 'video' | 'square'
type ImageCardAccent = 'primary' | 'secondary' | 'accent' | 'destructive' | 'success' | 'info' | 'muted'

interface ImageCardProps {
    /** 图片地址 */
    src: string
    /** 图片替代文本，空字符串表示纯装饰图 */
    alt?: string
    /** 图片区宽高比 */
    aspect?: ImageCardAspect
    /** 底栏主题色族 */
    accent?: ImageCardAccent
    /** 底栏标题（等宽大写工控排版） */
    title?: string
    /** 底栏描述文本 */
    description?: string
    /** 自定义 CSS 类名 */
    class?: ClassValue
}

const props = withDefaults(defineProps<ImageCardProps>(), {
    alt: '',
    aspect: undefined,
    accent: undefined,
    title: undefined,
    description: undefined,
    class: undefined,
})

const { t } = useLocale()
const imageRef = ref<HTMLImageElement | null>(null)
const { imageAttrs, isLoading } = useImageRequest(imageRef, () => props.src)
const Caption = optionalSlotElement('figcaption')

const classes = computed(() => cn(imageCardVariants(), props.class))

const imageClasses = computed(() =>
    cn(imageCardImageVariants({ aspect: props.aspect })),
)

const footerClasses = computed(() =>
    cn(imageCardFooterVariants({ accent: props.accent })),
)
</script>

<template>
    <figure :class="classes">
        <div class="relative" :aria-hidden="!props.alt.trim() || undefined">
            <img
                v-if="imageAttrs"
                ref="imageRef"
                loading="lazy"
                v-bind="imageAttrs"
                :alt="props.alt"
                :class="imageClasses"
            >
            <div v-else :class="imageClasses">
                <ImageFeedback state="error" :label="t('image.loadFailed')" :alt="props.alt" />
            </div>
            <ImageFeedback
                v-if="isLoading"
                state="loading"
                :label="t('image.loading')"
                class="absolute inset-0"
            />
        </div>
        <Caption :class="footerClasses">
            <slot>
                <div v-if="props.title?.trim()" class="font-mono text-sm font-bold uppercase tracking-widest [unicode-bidi:plaintext]">
                    {{ props.title }}
                </div>
                <p v-if="props.description?.trim()" class="mt-1 text-sm first:mt-0 [unicode-bidi:plaintext]">
                    {{ props.description }}
                </p>
            </slot>
        </Caption>
    </figure>
</template>
