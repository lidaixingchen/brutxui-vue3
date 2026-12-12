<script setup lang="ts">
import { BeforeAfter } from 'brutx-ui-vue'

function colorSample(fill: string) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="100%" height="100%" fill="${fill}"/></svg>`
    return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const beforeImg = colorSample('#FF6B6B')
const afterImg = colorSample('#4ECDC4')
</script>

<template>
    <div class="space-y-6 w-full max-w-[500px]">
        <p class="text-sm text-brutal-muted-foreground">对比前为珊瑚红，对比后为薄荷青。</p>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">水平方向</p>
            <BeforeAfter
                :before="beforeImg"
                :after="afterImg"
                before-alt="对比前的珊瑚红色块"
                after-alt="对比后的薄荷青色块"
                :default-value="40"
            />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">垂直方向</p>
            <BeforeAfter
                :before="beforeImg"
                :after="afterImg"
                before-alt="对比前的珊瑚红色块"
                after-alt="对比后的薄荷青色块"
                orientation="vertical"
                :default-value="40"
            />
        </div>

        <p class="text-xs text-brutal-muted-foreground leading-relaxed">
            提示：拖拽滑块的位置过渡尊重系统的「减少动态效果」设置。启用后分割线与裁剪区域将即时跟随，不再带有缓动动画。
        </p>
    </div>
</template>
