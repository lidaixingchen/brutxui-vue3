<script setup lang="ts">
import { Kbd } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 max-w-full flex-col gap-6">
        <!-- 快捷键组合示例 -->
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold text-brutal-muted-foreground">常用快捷键</p>
            <div class="flex flex-wrap gap-4 items-center">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span class="inline-flex items-center gap-1">
                        <Kbd>⌘</Kbd>
                        <span class="font-bold text-sm mx-1">+</span>
                        <Kbd>K</Kbd>
                    </span>
                    <span class="text-xs font-medium text-brutal-muted-foreground">打开命令面板</span>
                </div>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span class="inline-flex items-center gap-1">
                        <Kbd>Ctrl</Kbd>
                        <span class="font-bold text-sm mx-1">+</span>
                        <Kbd>S</Kbd>
                    </span>
                    <span class="text-xs font-medium text-brutal-muted-foreground">保存</span>
                </div>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span class="inline-flex items-center gap-1">
                        <Kbd>Shift</Kbd>
                        <span class="font-bold text-sm mx-1">+</span>
                        <Kbd>Tab</Kbd>
                    </span>
                    <span class="text-xs font-medium text-brutal-muted-foreground">反向缩进</span>
                </div>
            </div>
        </div>

        <!-- 尺寸对比 -->
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold text-brutal-muted-foreground">尺寸</p>
            <div class="flex flex-wrap items-end gap-3">
                <Kbd size="sm">Esc</Kbd>
                <Kbd size="md">Enter</Kbd>
                <Kbd size="lg">Space</Kbd>
            </div>
        </div>

        <!-- 变体对比 -->
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold text-brutal-muted-foreground">变体</p>
            <div class="flex flex-wrap items-center gap-3">
                <Kbd variant="default">Esc</Kbd>
                <Kbd variant="primary">Enter</Kbd>
                <Kbd variant="secondary">Tab</Kbd>
                <Kbd variant="accent">Space</Kbd>
                <Kbd variant="backlit">Fn</Kbd>
            </div>
        </div>
    </div>
</template>
