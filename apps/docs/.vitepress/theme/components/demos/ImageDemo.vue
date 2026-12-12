<script setup lang="ts">
import { withBase } from 'vitepress'
import { Image } from 'brutx-ui-vue'

const demoImage = withBase('/demo-preview.svg')
const unavailableImage = 'data:image/png;base64,'

const previewList = [
    'https://picsum.photos/seed/brutx1/800/600',
    'https://picsum.photos/seed/brutx2/800/600',
    'https://picsum.photos/seed/brutx3/800/600',
]
</script>

<template>
    <div class="space-y-8">
        <div>
            <h3 class="text-sm font-black mb-3">基础用法</h3>
            <div class="max-w-sm mx-auto">
                <Image
                    src="https://picsum.photos/seed/brutx-basic/400/300"
                    alt="基础图片示例"
                    class="w-full"
                />
            </div>
        </div>

        <div>
            <h3 class="text-sm font-black mb-3">大图预览（点击放大）</h3>
            <div class="max-w-sm mx-auto">
                <Image
                    src="https://picsum.photos/seed/brutx-preview/400/300"
                    alt="点击预览图片"
                    preview
                    class="w-full"
                />
            </div>
        </div>

        <div>
            <h3 class="text-sm font-black mb-3">多图预览（左右切换）</h3>
            <div class="max-w-sm mx-auto">
                <Image
                    :src="previewList[0]"
                    :preview-src-list="previewList"
                    alt="多图预览"
                    preview
                    class="w-full"
                />
            </div>
        </div>

        <div>
            <h3 class="text-sm font-black mb-3">懒加载</h3>
            <div class="aspect-8/5 max-w-sm mx-auto">
                <Image
                    :src="demoImage"
                    alt="BrutxUI 组件样式预览"
                    loading="lazy"
                    class="block"
                />
            </div>
            <p class="text-xs text-brutal-muted-foreground">
                示例素材为 800 × 500，外层按 8∶5 预留空间。更换素材时，将外层宽高比设为新素材的实际比例。
            </p>
        </div>

        <div>
            <h3 class="text-sm font-black mb-3">加载失败 + Fallback</h3>
            <div class="aspect-8/5 max-w-sm mx-auto">
                <Image
                    :src="unavailableImage"
                    :fallback="demoImage"
                    alt="备用图片中的 BrutxUI 组件样式预览"
                    class="block"
                />
            </div>
        </div>
    </div>
</template>
