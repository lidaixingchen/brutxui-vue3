<script setup lang="ts">
import { computed, ref, nextTick, useId, inject, provide, type ComputedRef } from 'vue';
import { Check, ChevronRight, File, Folder, FolderOpen, Loader2, RotateCw } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { canHandleSelectionKey } from '@/lib/selection-keyboard';
import { useLocale } from '@/composables/useLocale';
import { iconSizeVariants } from '@/lib/icon-size-variants';
import { treeItemVariants } from './tree-view-variants';
import { getCheckStateMap, isTreeViewLeaf, TREE_CHECK_STATES_KEY, TREE_FILTER_VISIBLE_IDS_KEY, TREE_TAB_STOP_ID_KEY } from './tree-view-utils';
import { getTreeNavigationKey, useTreeNodeRtl } from '@/lib/tree-focus';
import { BASE_INDENT_TREE_VIEW, treeChevronBaseClass, treeChevronRtlClass, treeChevronExpandedClass, treeIndentStyle, treeLabelBaseClass, treeDecorationClasses } from '@/lib/tree-variants';
import Button from '../button/Button.vue';
import Checkbox from '../checkbox/Checkbox.vue';
import type { CheckState, SelectionMode, TreeNode, TreeViewContext } from './types';

const context = inject<TreeViewContext | null>('TreeViewContext', null);
const { t } = useLocale();
const filterVisibleIds = inject(TREE_FILTER_VISIBLE_IDS_KEY, null);
const treeTabStopId = inject(TREE_TAB_STOP_ID_KEY, null);
const checkboxTabIndex = treeTabStopId ? -1 : undefined;


const contentId = `tree-content-${useId()}`

interface TreeViewNodeProps {
    node: TreeNode;
    selectedId?: string | null;
    expandedIds: Set<string>;
    depth?: number;
    isFirstRoot?: boolean;
    selectionMode?: SelectionMode;
    checkedIds?: Set<string>;
    disabled?: boolean;
    highlightedId?: string;
}

const props = withDefaults(defineProps<TreeViewNodeProps>(), {
    selectedId: null,
    highlightedId: undefined,
    depth: 0,
    isFirstRoot: false,
    selectionMode: 'single',
    checkedIds: () => new Set(),
    disabled: false,
});

const emit = defineEmits<{
    'toggle': [id: string];
    'select': [node: TreeNode];
    'check': [node: TreeNode];
    'focus-prev': [];
    'focus-next': [];
    'focus-parent': [];
    'focus-first-child': [];
    'focus-first': [];
    'focus-last': [];
    'pointer-enter': [id: string];
    'pointer-leave': [id: string];
}>();

const treeItemRef = ref<HTMLDivElement | null>(null);
const rtl = useTreeNodeRtl(treeItemRef);
const isFocused = ref(false);
const isFocusVisible = ref(false);
const selectionMarkSizeClasses = iconSizeVariants({ size: 'md' });
const isHighlighted = computed(() => props.highlightedId === undefined
    ? isFocused.value
    : props.highlightedId === props.node.id)

const isLeaf = computed(() => isTreeViewLeaf(props.node, context?.lazy?.value ?? false));
const isExpanded = computed(() => props.expandedIds.has(props.node.id));
const isSelected = computed(() => props.selectedId === props.node.id);
const isHidden = computed(() => props.node.hidden || filterVisibleIds?.value?.has(props.node.id) === false);
const tabIndex = computed(() => {
    const isTabStop = treeTabStopId ? treeTabStopId.value === props.node.id : isSelected.value || props.isFirstRoot;
    return !props.disabled && isTabStop ? 0 : -1;
});
const isCheckboxMode = computed(() => props.selectionMode === 'checkbox');

const isLoading = computed(() => {
    return props.node.loading || (context?.loadingKeys.value.has(props.node.id) ?? false);
});
const isFailed = computed(() => {
    return context?.failedKeys.value.has(props.node.id) ?? false;
});
const showRetry = computed(() => {
    return isFailed.value && (context?.retryOnError.value ?? false);
});
const retryLabel = computed(() => t('treeView.retryLoad', { label: props.node.label }));

const isDragOver = computed(() => {
    return context?.dragOverNode.value?.id === props.node.id;
});
const dragOverType = computed(() => {
    return isDragOver.value ? context?.dropType.value : null;
});

const dragClasses = computed(() => {
    if (!isDragOver.value || !dragOverType.value) return '';
    if (dragOverType.value === 'before') {
        // 虚线指示边框：border-brutal-dashed 专供拖拽指示（随 --brutal-border-color 主题化）
        return 'border-t-4 border-brutal-dashed';
    }
    if (dragOverType.value === 'after') {
        return 'border-b-4 border-brutal-dashed';
    }
    if (dragOverType.value === 'inner') {
        // 5% 叠色随 --brutal-overlay-subtle 主题化（亮/暗由 :root/.dark 提供）
        return 'border-2 border-solid border-brutal bg-brutal-overlay-subtle';
    }
    return '';
});

function handleDragStart(e: DragEvent) {
    if (props.disabled) return;
    context?.onNodeDragStart(e, props.node);
}

function handleDragOver(e: DragEvent) {
    if (props.disabled) return;
    const rect = e.currentTarget instanceof HTMLElement 
        ? e.currentTarget.getBoundingClientRect() 
        : null;
    if (rect) {
        context?.onNodeDragOver(e, props.node, rect, e.clientY);
    }
}

function handleDragEnter(e: DragEvent) {
    if (props.disabled) return;
    context?.onNodeDragEnter(e, props.node);
}

function handleDragLeave(e: DragEvent) {
    if (props.disabled) return;
    context?.onNodeDragLeave(e, props.node);
}

function handleDragEnd(e: DragEvent) {
    if (props.disabled) return;
    context?.onNodeDragEnd(e, props.node);
}

function handleDrop(e: DragEvent) {
    if (props.disabled) return;
    context?.onNodeDrop(e, props.node);
}

function handleRetry() {
    const item = treeItemRef.value;
    if (item?.contains(item.ownerDocument.activeElement)) item.focus({ preventScroll: true });
    context?.triggerLoad(props.node);
}

const checkStates: ComputedRef<ReadonlyMap<string, CheckState>> = inject(TREE_CHECK_STATES_KEY, null)
    ?? computed((): ReadonlyMap<string, CheckState> => {
        if (!isCheckboxMode.value) return new Map<string, CheckState>()
        return getCheckStateMap([props.node], props.checkedIds)
    })
provide(TREE_CHECK_STATES_KEY, checkStates)

const checkState = computed<CheckState>(() => {
    if (!isCheckboxMode.value) return 'unchecked'
    return checkStates.value.get(props.node.id) ?? 'unchecked'
})

const isChecked = computed(() => checkState.value === 'checked');
const isIndeterminate = computed(() => checkState.value === 'indeterminate');

const ariaChecked = computed(() => {
    if (!isCheckboxMode.value) return undefined
    if (isIndeterminate.value) return 'mixed'
    return isChecked.value ? 'true' : 'false'
})

const itemClass = computed(() =>
    cn(treeItemVariants({ retry: showRetry.value }))
);

const selectionMarkSlotClasses = computed(() => cn(selectionMarkSizeClasses, 'flex-shrink-0'));
const selectionMarkClasses = computed(() => cn(selectionMarkSizeClasses, 'stroke-[3]'));

const arrowSlotClass = computed(() => cn('size-4 shrink-0', isLoading.value && '@max-3xs/tree:hidden'));
const chevronClass = computed(() =>
    cn(arrowSlotClass.value, treeChevronBaseClass, isExpanded.value ? treeChevronExpandedClass : rtl.value && treeChevronRtlClass)
)

const indentStyle = computed(() => treeIndentStyle(props.depth, BASE_INDENT_TREE_VIEW));

function handleCheckboxUpdate() {
    if (!props.disabled) emit('check', props.node)
}

function handleFocusIn(event: FocusEvent) {
    const target = event.target
    if (!(target instanceof Element)) return
    if (target.closest('[role="treeitem"]') === treeItemRef.value) {
        isFocused.value = true
        isFocusVisible.value = target.matches(':focus-visible')
    }
}

function handleFocusOut(event: FocusEvent) {
    const nextTarget = event.relatedTarget
    if (!(nextTarget instanceof Element) || nextTarget.closest('[role="treeitem"]') !== treeItemRef.value) {
        isFocused.value = false
        isFocusVisible.value = false
    }
}

const handleKeydown = (e: KeyboardEvent) => {
    if (!canHandleSelectionKey(e)) return;
    const target = e.target
    if (target instanceof Element && target.closest('[role="treeitem"]') !== e.currentTarget) return;
    if (props.disabled && (e.key === ' ' || e.key === 'Enter')) return;
    // 仅拦截子控件（Checkbox / 重试按钮）自身消费的 Space/Enter，避免 check/toggle 被二次处理；
    // 导航键（方向键/Home/End）子控件不消费，应继续冒泡到 treeitem 以维持树级键盘导航
    if (e.target !== e.currentTarget && (e.key === ' ' || e.key === 'Enter')) return;
    switch (getTreeNavigationKey(e.key, rtl.value)) {
        case ' ':
            e.preventDefault();
            if (isCheckboxMode.value) {
                if (!props.disabled) emit('check', props.node)
            } else if (isLeaf.value) {
                emit('select', props.node);
            } else {
                emit('toggle', props.node.id);
                emit('select', props.node);
            }
            break;
        case 'Enter':
            e.preventDefault();
            if (isCheckboxMode.value) {
                if (!props.disabled) emit('check', props.node)
            } else if (isLeaf.value) {
                emit('select', props.node);
            } else {
                emit('toggle', props.node.id);
                emit('select', props.node);
            }
            break;
        case 'expand':
            e.preventDefault();
            if (!props.disabled && !isLeaf.value && !isExpanded.value) {
                emit('toggle', props.node.id);
                emit('select', props.node);
            } else if (!isLeaf.value && isExpanded.value) {
                emit('focus-first-child');
            }
            break;
        case 'collapse':
            e.preventDefault();
            if (!props.disabled && !isLeaf.value && isExpanded.value) {
                emit('toggle', props.node.id);
                emit('select', props.node);
            } else {
                emit('focus-parent');
            }
            break;
        case 'ArrowUp':
            e.preventDefault();
            emit('focus-prev');
            break;
        case 'ArrowDown':
            e.preventDefault();
            emit('focus-next');
            break;
        case 'Home':
            e.preventDefault();
            emit('focus-first');
            break;
        case 'End':
            e.preventDefault();
            emit('focus-last');
            break;
    }
};

const handleClick = () => {
    if (props.disabled) return
    if (isLeaf.value) {
        emit('select', props.node);
    } else {
        emit('toggle', props.node.id);
        emit('select', props.node);
    }
}

const focus = () => {
    nextTick(() => {
        treeItemRef.value?.focus();
    });
};

function disableLeavingGroup(group: Element) {
    group.setAttribute('inert', '');
}

defineExpose({ focus, nodeId: props.node.id });
</script>

<template>
    <div
        v-show="!isHidden"
        ref="treeItemRef"
        class="focus:outline-hidden"
        role="treeitem"
        :data-tree-node-id="node.id"
        :data-hidden="isHidden ? 'true' : undefined"
        :tabindex="tabIndex"
        :aria-expanded="!isLeaf ? isExpanded : undefined"
        :aria-controls="!isLeaf && isExpanded ? contentId : undefined"
        :aria-label="node.label"
        :aria-selected="isSelected"
        :aria-checked="ariaChecked"
        :aria-disabled="disabled || undefined"
        :aria-busy="isLoading || undefined"
        @mousedown.self="disabled && $event.preventDefault()"
        @focusin="handleFocusIn"
        @focusout="handleFocusOut"
        @keydown="handleKeydown"
    >
        <div
            :class="[itemClass, dragClasses]"
            :style="indentStyle"
            :data-highlighted="isHighlighted && !disabled && !isDragOver ? '' : undefined"
            :data-focus-visible="isFocusVisible ? '' : undefined"
            :data-disabled="disabled ? '' : undefined"
            :draggable="context?.draggable.value && !disabled"
            @click="handleClick"
            @pointerenter="emit('pointer-enter', node.id)"
            @pointerleave="emit('pointer-leave', node.id)"
            @dragstart="handleDragStart"
            @dragover="handleDragOver"
            @dragenter="handleDragEnter"
            @dragleave="handleDragLeave"
            @dragend="handleDragEnd"
            @drop="handleDrop"
        >
            <ChevronRight
                v-if="!isLeaf"
                :class="chevronClass"
                aria-hidden="true"
            />
            <span v-else :class="arrowSlotClass" />

            <Checkbox
                v-if="isCheckboxMode"
                :checked="isChecked ? true : (isIndeterminate ? 'indeterminate' : false)"
                :disabled="disabled"
                :tabindex="checkboxTabIndex"
                :aria-label="node.label"
                size="sm"
                class="flex-shrink-0"
                @click.stop
                @update:checked="handleCheckboxUpdate"
            />

            <Loader2 v-if="isLoading" aria-hidden="true" class="size-4 animate-spin motion-reduce:animate-none shrink-0 @max-3xs/tree:order-first" />
            <template v-else>
                <FolderOpen v-if="!isLeaf && isExpanded" :class="treeDecorationClasses" aria-hidden="true" />
                <Folder v-else-if="!isLeaf" :class="treeDecorationClasses" aria-hidden="true" />
                <File v-else :class="treeDecorationClasses" aria-hidden="true" />
            </template>

            <span :class="treeLabelBaseClass" data-tree-label>{{ node.label }}</span>

            <span
                v-if="!isCheckboxMode"
                :class="selectionMarkSlotClasses"
                aria-hidden="true"
            >
                <Check v-if="isSelected" :class="selectionMarkClasses" />
            </span>

            <Button
                v-if="showRetry"
                type="button"
                size="icon"
                variant="primary"
                class="ms-auto size-7 shrink-0 @max-3xs/tree:me-1"
                :disabled="disabled"
                :aria-label="retryLabel"
                :title="retryLabel"
                @click.stop="handleRetry"
            >
                <RotateCw class="size-4" aria-hidden="true" />
            </Button>
        </div>

        <Transition name="tree-expand" @before-leave="disableLeavingGroup">
            <div v-if="!isLeaf && isExpanded" :id="contentId" role="group">
                <TreeViewNode
                    v-for="child in node.children"
                    :key="child.id"
                    :node="child"
                    :selected-id="selectedId"
                    :expanded-ids="expandedIds"
                    :depth="depth + 1"
                    :selection-mode="selectionMode"
                    :checked-ids="checkedIds"
                    :disabled="child.disabled ?? false"
                    :highlighted-id="highlightedId"
                    @toggle="emit('toggle', $event)"
                    @select="emit('select', $event)"
                    @check="emit('check', $event)"
                    @focus-prev="emit('focus-prev')"
                    @focus-next="emit('focus-next')"
                    @focus-parent="emit('focus-parent')"
                    @focus-first-child="emit('focus-first-child')"
                    @focus-first="emit('focus-first')"
                    @focus-last="emit('focus-last')"
                    @pointer-enter="emit('pointer-enter', $event)"
                    @pointer-leave="emit('pointer-leave', $event)"
                />
            </div>
        </Transition>
    </div>
</template>

<style scoped>
.tree-expand-enter-active,
.tree-expand-leave-active {
    transition: opacity 0.15s ease, grid-template-rows 0.2s ease;
    overflow: hidden;
    display: grid;
    grid-template-rows: 1fr;
}
.tree-expand-enter-from,
.tree-expand-leave-to {
    opacity: 0;
    grid-template-rows: 0fr;
}

@media (prefers-reduced-motion: reduce) {
    .tree-expand-enter-active,
    .tree-expand-leave-active {
        transition: none;
    }
}
</style>
