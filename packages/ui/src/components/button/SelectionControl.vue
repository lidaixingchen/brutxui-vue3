<script setup lang="ts">
import SelectionClearButton from './SelectionClearButton.vue'

defineProps<{
    open?: boolean
    showClear: boolean
    clearLabel: string
}>()

const emit = defineEmits<{ clear: [event: MouseEvent] }>()
</script>

<template>
    <div
        v-bind="{ 'data-selection-control': '', 'data-open': open ? '' : undefined }"
        class="relative flex w-full min-w-0 items-center gap-x-1"
    >
        <slot />
        <SelectionClearButton
            v-if="showClear"
            v-bind="{ 'data-select-clear': '' }"
            class="shrink-0"
            :aria-label="clearLabel"
            @click="emit('clear', $event)"
        />
    </div>
</template>

<style scoped>
@layer components {
    [data-selection-control],
    [data-selection-control] :deep([data-select-mover]) {
        --tw-translate-x: 0px;
        --tw-translate-y: 0px;
    }
}

[data-selection-control],
[data-selection-control] :deep([data-select-mover]) {
    --select-trigger-offset-x: var(--tw-translate-x, 0px);
    --select-trigger-offset-y: var(--tw-translate-y, 0px);
}

/* 命中层抵消表面位移，使指针可在原始按钮区域触发选择。 */
[data-selection-control] :deep([role="combobox"]::before) {
    position: absolute;
    z-index: -1;
    inset: calc(-1 * var(--brutal-border-width, 3px));
    border-radius: inherit;
    forced-color-adjust: none;
    content: '';
    transition: inherit;
}

[data-selection-control] :deep([role="combobox"]::before),
[data-select-clear] {
    translate: calc(-1 * var(--select-trigger-offset-x)) calc(-1 * var(--select-trigger-offset-y));
}

/* 主按钮与清除动作相邻，外壳位移和命中补偿需在同一帧生效。 */
[data-selection-control]:has([data-select-clear]),
[data-selection-control]:has([data-select-clear]) :deep([role="combobox"]::before) {
    transition: none;
}

/* 清除按钮独立获得焦点，支持锚点定位时与触发器内部的占位对齐。 */
[data-selection-control] :deep([data-clear-slot]) {
    display: none;
}

@supports (anchor-scope: --select-clear) and (left: anchor(left)) {
    [data-selection-control] {
        anchor-scope: --select-clear;
    }

    [data-selection-control] :deep([data-clear-slot]) {
        display: block;
        anchor-name: --select-clear;
    }

    [data-select-clear] {
        position: absolute;
        position-anchor: --select-clear;
        left: anchor(left);
        top: anchor(top);
    }
}
</style>
