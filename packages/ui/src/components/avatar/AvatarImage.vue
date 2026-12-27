<script setup lang="ts">
import { computed, onBeforeUnmount, type ImgHTMLAttributes } from 'vue'
import { AvatarImage as AvatarImagePrimitive, injectAvatarRootContext } from 'reka-ui'
import { cn } from '@/lib/utils'

interface AvatarImageProps {
    src?: string
    alt?: string
    class?: string
}

// alt 默认空字符串：未显式提供时输出 alt=""（语义化为装饰性图片），
// 读屏跳过该图而不会读出文件名；需语义化图片时必须显式传 alt。
const props = withDefaults(defineProps<AvatarImageProps>(), {
    alt: '',
    src: undefined,
    class: undefined,
})

const { imageLoadingStatus } = injectAvatarRootContext()

onBeforeUnmount(() => {
    // 图片与回退内容共享根状态，条件移除图片后仍需显示回退内容。
    imageLoadingStatus.value = 'idle'
})

const imageAttrs = computed(() => ({
    alt: props.alt,
    role: props.alt ? 'img' : 'presentation',
} satisfies ImgHTMLAttributes))

const classes = computed(() =>
    cn('aspect-square h-full w-full object-cover', props.class)
)
</script>

<template>
    <AvatarImagePrimitive
        :key="src"
        :src="src ?? ''"
        v-bind="imageAttrs"
        :class="classes"
    />
</template>
