<script setup lang="ts">
import { ref, shallowRef, computed, watch, watchEffect, provide, onMounted, onBeforeUnmount, nextTick, type ComputedRef } from 'vue';
import { panelContainerSize, queryContainerGrid } from '@/lib/container-classes';
import { getDocument } from '@/lib/env';
import type { ElementLabelAttributes } from '@/lib/field-attributes';
import { cn } from '@/lib/utils';
import { getOwnedTreeItem, getVisibleTreeItems, isEnabledTreeItem, treeRtlKey, useTreeFocusContinuity, useTreePointerHighlight } from '@/lib/tree-focus';
import { useElementRtl } from '@/lib/element-direction';
import TreeViewNode from './TreeViewNode.vue';
import { getAllDescendantIds, createTreeIndex, createTreeCheckIndex, isTreeViewLeaf, moveNode, cloneTree, TREE_CHECK_STATES_KEY, TREE_FILTER_VISIBLE_IDS_KEY, TREE_TAB_STOP_ID_KEY } from './tree-view-utils';
import { useLocale } from '@/composables/useLocale';
import type { CheckState, SelectionMode, TreeNode, TreeViewContext } from './types';

export type { CheckState, SelectionMode, TreeNode, TreeViewContext };

interface TreeViewProps extends /* @vue-ignore */ ElementLabelAttributes {
    nodes: TreeNode[];
    modelValue?: string | null;
    checkedIds?: string[];
    selectionMode?: SelectionMode;
    defaultExpanded?: string[];
    class?: string;
    
    // Drag & Drop
    draggable?: boolean;
    allowDrag?: (node: TreeNode) => boolean;
    allowDrop?: (dragNode: TreeNode, dropNode: TreeNode, dropType: 'before' | 'after' | 'inner') => boolean;
    
    // Lazy Loading
    lazy?: boolean;
    load?: (node: TreeNode) => Promise<TreeNode[]>;
    retryOnError?: boolean;
    
    // Filter
    filterable?: boolean;
    filterMethod?: (query: string, node: TreeNode) => boolean;
}

const props = withDefaults(defineProps<TreeViewProps>(), {
    modelValue: null,
    checkedIds: () => [],
    selectionMode: 'single',
    defaultExpanded: () => [],
    class: undefined,
    draggable: false,
    allowDrag: undefined,
    allowDrop: undefined,
    lazy: false,
    load: undefined,
    retryOnError: false,
    filterable: false,
    filterMethod: undefined,
});

const emit = defineEmits<{
    'update:modelValue': [id: string | null];
    'update:checkedIds': [ids: string[]];
    'update:expanded': [ids: string[]];
    'update:nodes': [nodes: TreeNode[]];
    'select': [node: TreeNode];
    'expand': [id: string, expanded: boolean];
    'check': [node: TreeNode, checked: boolean];
    
    // Drag & Drop Events
    'node-drag-start': [event: DragEvent, node: TreeNode];
    'node-drag-enter': [event: DragEvent, node: TreeNode];
    'node-drag-leave': [event: DragEvent, node: TreeNode];
    'node-drag-over': [event: DragEvent, node: TreeNode];
    'node-drag-end': [event: DragEvent, node: TreeNode];
    'node-drop': [event: DragEvent, node: TreeNode, dropType: 'before' | 'after' | 'inner'];
}>();

const { t } = useLocale();

const treeRootRef = ref<HTMLDivElement | null>(null);
provide(treeRtlKey, useElementRtl(treeRootRef));

const localNodes = ref<TreeNode[]>([]);
// 复用数据更新信号处理原地变更，展开和折叠只依赖可见结构。
const localNodeUpdates = ref(0);
// 父级原样回写时保留本地节点引用，使懒加载与拖拽流程共用同一份节点状态。
let lastEmittedNodes: TreeNode[] | null = null;

watch(
    () => props.nodes,
    (newVal) => {
        const keepsLocalNodes = newVal === lastEmittedNodes || newVal === localNodes.value;
        lastEmittedNodes = null;
        if (keepsLocalNodes) {
            localNodeUpdates.value++;
            return;
        }
        localNodes.value = cloneTree(newVal);
    },
    { immediate: true, deep: true }
);

function emitNodesUpdate() {
    localNodeUpdates.value++;
    emit('update:nodes', localNodes.value);
    lastEmittedNodes = localNodes.value;
}

const initiallyExpandedIds = new Set(props.defaultExpanded);
const manualExpandedIds = shallowRef(initiallyExpandedIds);
const filterQuery = ref('');
// 查询期间的手动展开和折叠只影响当前查询。
const filterExpansionOverrides = ref(new Map<string, boolean>());

const filterResult = computed(() => {
    const query = filterQuery.value;
    if (!props.filterable || !query) return undefined;

    const visibleIds = new Set<string>();
    const expandedIds = new Set<string>();
    const method = props.filterMethod;
    const normalizedQuery = query.toLowerCase();
    const lazy = props.lazy;

    function visit(nodes: TreeNode[]): boolean {
        let matched = false;
        for (const node of nodes) {
            if (node.hidden) continue;
            const selfMatch = method ? method(query, node) : node.label.toLowerCase().includes(normalizedQuery);
            const descendantMatch = node.children && !isTreeViewLeaf(node, lazy) && visit(node.children);
            if (descendantMatch) expandedIds.add(node.id);
            if (selfMatch || descendantMatch) {
                visibleIds.add(node.id);
                matched = true;
            }
        }
        return matched;
    }

    visit(localNodes.value);
    return { visibleIds, expandedIds };
});

const filterVisibleIds = computed(() => filterResult.value?.visibleIds);
const expandedIds = computed(() => {
    const result = filterResult.value;
    if (!result) return manualExpandedIds.value;
    const ids = new Set([...manualExpandedIds.value, ...result.expandedIds]);
    for (const [id, expanded] of filterExpansionOverrides.value) {
        if (expanded) ids.add(id);
        else ids.delete(id);
    }
    return ids;
});

let lastReportedExpandedIds: ReadonlySet<string> = expandedIds.value;

function emitExpandedUpdate(ids: ReadonlySet<string>) {
    lastReportedExpandedIds = ids;
    emit('update:expanded', Array.from(ids));
}

function reportExpandedChange(ids: ReadonlySet<string>) {
    const previousIds = lastReportedExpandedIds;
    if (ids.size !== previousIds.size || [...ids].some(id => !previousIds.has(id))) {
        emitExpandedUpdate(ids);
    }
}

watch(expandedIds, reportExpandedChange);

useTreeFocusContinuity(
    treeRootRef,
    () => [localNodes.value, localNodeUpdates.value, expandedIds.value, filterVisibleIds.value, props.lazy],
);

const treeIndex = computed(() => createTreeIndex(localNodes.value))
const nodesById = computed(() => treeIndex.value.nodes)
const checkedSet = computed(() => new Set(props.checkedIds));
const checkIndex = computed(() => props.selectionMode === 'checkbox'
    ? createTreeCheckIndex(treeIndex.value, checkedSet.value)
    : undefined)
const checkStates: ComputedRef<ReadonlyMap<string, CheckState>> = computed(() =>
    checkIndex.value?.states ?? new Map<string, CheckState>(),
)
const tabStopId = computed(() => {
    const selectedId = props.modelValue
    const expanded = expandedIds.value
    const filterVisible = filterVisibleIds.value
    const lazy = props.lazy
    let firstEnabledId: string | undefined

    function findTabStop(nodes: TreeNode[]): string | undefined {
        for (const node of nodes) {
            if (node.hidden || filterVisible?.has(node.id) === false) continue
            if (!node.disabled) {
                if (selectedId === null || node.id === selectedId) return node.id
                firstEnabledId ??= node.id
            }
            if (node.children && expanded.has(node.id) && !isTreeViewLeaf(node, lazy)) {
                const childTabStopId = findTabStop(node.children)
                if (childTabStopId !== undefined) return childTabStopId
            }
        }
        return undefined
    }

    return findTabStop(localNodes.value) ?? firstEnabledId
})
const { pointerHighlightedId, handleNodePointerEnter, handleNodePointerLeave } = useTreePointerHighlight(treeRootRef, filterQuery)

function toggleExpand(id: string) {
    const node = nodesById.value.get(id);
    if (node?.disabled) return;
    const expanded = !expandedIds.value.has(id);
    if (filterResult.value) {
        filterExpansionOverrides.value.set(id, expanded);
    } else {
        const nextSet = new Set(manualExpandedIds.value);
        if (expanded) nextSet.add(id);
        else nextSet.delete(id);
        manualExpandedIds.value = nextSet;
    }
    if (expanded && node && canLoadOnExpand(node)) {
        triggerLoad(node);
    }
    emit('expand', id, expanded);
    emitExpandedUpdate(expandedIds.value);
}

function selectNode(node: TreeNode) {
    if (node.disabled) return;
    emit('update:modelValue', node.id);
    emit('select', node);
}

function toggleCheck(node: TreeNode) {
    if (node.disabled || !checkIndex.value) return
    const { ids, checked } = checkIndex.value.toggle(node)
    emit('update:checkedIds', ids)
    emit('check', node, checked)
}

function getTreeItems(): HTMLElement[] {
    const root = treeRootRef.value
    return root ? getVisibleTreeItems(root) : []
}

function getNavigableTreeItems(): HTMLElement[] {
    return getTreeItems().filter(isEnabledTreeItem)
}

function focusAdjacent(direction: -1 | 1) {
    const doc = getDocument()
    if (!doc) return
    const items = getTreeItems()
    if (items.length === 0) return
    const activeEl = doc.activeElement
    const currentItem = activeEl instanceof HTMLElement
        ? activeEl.closest('[role="treeitem"]')
        : null
    const currentIndex = currentItem instanceof HTMLElement
        ? items.indexOf(currentItem)
        : -1
    let nextIndex = currentIndex + direction
    while (
        nextIndex >= 0 &&
        nextIndex < items.length &&
        !isEnabledTreeItem(items[nextIndex])
    ) {
        nextIndex += direction
    }
    if (nextIndex >= 0 && nextIndex < items.length) items[nextIndex]?.focus()
}

function handleFocusPrev() {
    focusAdjacent(-1)
}

function handleFocusNext() {
    focusAdjacent(1)
}

function handleFocusParent() {
    const doc = getDocument()
    if (!doc) return
    const items = getNavigableTreeItems()
    if (items.length === 0) return
    const activeEl = doc.activeElement
    if (!(activeEl instanceof HTMLElement)) return
    let currentItem = activeEl.closest('[role="treeitem"]')
    if (!(currentItem instanceof HTMLElement)) return
    let parentItem = currentItem.parentElement?.closest('[role="treeitem"]')
    while (parentItem instanceof HTMLElement && !items.includes(parentItem)) {
        currentItem = parentItem
        parentItem = currentItem.parentElement?.closest('[role="treeitem"]')
    }
    if (parentItem instanceof HTMLElement && items.includes(parentItem)) parentItem.focus()
}

function handleFocusFirstChild() {
    const root = treeRootRef.value
    const doc = getDocument()
    if (!root || !doc) return
    const currentItem = getOwnedTreeItem(root, doc.activeElement)
    if (!currentItem) return
    const firstChild = getNavigableTreeItems().find(item => getOwnedTreeItem(root, item.parentElement) === currentItem)
    firstChild?.focus()
}

function handleFocusFirst() {
    const items = getNavigableTreeItems()
    if (items.length === 0) return
    items[0].focus()
}

function handleFocusLast() {
    const items = getNavigableTreeItems()
    if (items.length === 0) return
    items[items.length - 1].focus()
}

const draggedNode = ref<TreeNode | null>(null);
const dragOverNode = ref<TreeNode | null>(null);
const dropType = ref<'before' | 'after' | 'inner' | null>(null);

const loadingKeys = ref<Set<string>>(new Set());
const failedKeys = ref<Set<string>>(new Set());
const activeLoads = new Map<string, { node: TreeNode; ownsLoading: boolean }>();

function clearLoad(nodeId: string) {
    activeLoads.delete(nodeId);
    loadingKeys.value.delete(nodeId);
}

function canDrag(node: TreeNode) {
    return props.draggable && !node.disabled && (props.allowDrag?.(node) ?? true)
}

function resetDrag() {
    draggedNode.value = null
    dragOverNode.value = null
    dropType.value = null
}

const currentDragSource = computed(() => draggedNode.value ? nodesById.value.get(draggedNode.value.id) : undefined)
watchEffect(() => {
    if (!draggedNode.value) return
    const source = currentDragSource.value
    if (!source || !canDrag(source)) resetDrag()
})

const draggedSubtreeIds = computed(() => currentDragSource.value
    ? new Set(getAllDescendantIds(currentDragSource.value))
    : undefined);

function getDropTarget(node: TreeNode, type: NonNullable<typeof dropType.value>) {
    const source = currentDragSource.value;
    const target = nodesById.value.get(node.id);
    if (!source || !canDrag(source) || !target || target.disabled || draggedSubtreeIds.value?.has(target.id)) return;
    // 加载结果会整体替换子节点。插入位置所在的每一层目录都需要先完成加载。
    const { parents } = treeIndex.value
    let branch = type === 'inner' ? target : parents.get(target.id)
    while (branch) {
        if (branch.loading || loadingKeys.value.has(branch.id) || (props.lazy && props.load && !branch.loaded)) return
        branch = parents.get(branch.id)
    }
    if (props.allowDrop && !props.allowDrop(source, target, type)) return;
    return target;
}

function canLoadOnExpand(node: TreeNode) {
    return props.lazy && Boolean(props.load) && !node.loaded && !node.isLeaf && !node.disabled;
}

onMounted(() => {
    if (!initiallyExpandedIds.size) return;
    watch(() => {
        const candidates: TreeNode[] = [];
        if (!props.lazy || !props.load) return candidates;
        const expanded = expandedIds.value;
        const visible = filterVisibleIds.value;
        function collectVisibleBranches(nodes: TreeNode[]) {
            for (const node of nodes) {
                if (node.hidden || visible?.has(node.id) === false || !expanded.has(node.id)) continue;
                if (initiallyExpandedIds.has(node.id) && canLoadOnExpand(node)) candidates.push(node);
                if (node.children && !isTreeViewLeaf(node, props.lazy)) collectVisibleBranches(node.children);
            }
        }
        collectVisibleBranches(localNodes.value);
        return candidates;
    }, (candidates) => {
        for (const node of candidates) {
            if (!failedKeys.value.has(node.id)) void triggerLoad(node);
        }
    }, { immediate: true, flush: 'post' });
});

watchEffect(() => {
    if (!loadingKeys.value.size && !failedKeys.value.size) return;
    const index = nodesById.value;
    for (const [nodeId, request] of activeLoads) {
        const node = index.get(nodeId);
        if (!node || node.loaded) {
            if (node === request.node && request.ownsLoading) node.loading = false;
            clearLoad(nodeId);
        }
    }
    for (const nodeId of failedKeys.value) {
        const node = index.get(nodeId);
        if (!node || node.loaded) failedKeys.value.delete(nodeId);
    }
});

onBeforeUnmount(() => activeLoads.clear());

async function triggerLoad(node: TreeNode) {
    const nodeId = node.id;
    if (activeLoads.has(nodeId)) return;

    const request = { node, ownsLoading: !node.loading };
    activeLoads.set(nodeId, request);
    loadingKeys.value.add(nodeId);
    node.loading = true;
    failedKeys.value.delete(nodeId);
    emitNodesUpdate();
    
    try {
        const result = await props.load?.(node);
        // 同一轮父级更新可能在请求完成的微任务之后传入组件。
        await nextTick();
        if (activeLoads.get(nodeId) !== request) return;
        const currentNode = nodesById.value.get(nodeId);
        if (!currentNode || currentNode.loaded) return;
        if (result) {
            currentNode.children = result;
        }
        currentNode.loaded = true;
        currentNode.loading = false;
        emitNodesUpdate();
    } catch (err) {
        await nextTick();
        if (activeLoads.get(nodeId) !== request) return;
        const currentNode = nodesById.value.get(nodeId);
        if (!currentNode || currentNode.loaded) return;
        console.error(`Failed to load children for node ${nodeId}:`, err);
        currentNode.loading = false;
        currentNode.loaded = false;
        failedKeys.value.add(nodeId);
        emitNodesUpdate();
    } finally {
        if (activeLoads.get(nodeId) === request) clearLoad(nodeId);
    }
}

function onNodeDragStart(event: DragEvent, node: TreeNode) {
    if (!canDrag(node)) {
        event.preventDefault();
        return;
    }
    draggedNode.value = node;
    emit('node-drag-start', event, node);
}

const DROP_EDGE_SHARE = 0.25

function onNodeDragOver(event: DragEvent, node: TreeNode, rect: DOMRect, clientY: number) {
    if (!props.draggable || !draggedNode.value) return;
    
    const relativeY = clientY - rect.top;
    let type: 'before' | 'after' | 'inner';
    if (relativeY < rect.height * DROP_EDGE_SHARE) {
        type = 'before';
    } else if (relativeY > rect.height * (1 - DROP_EDGE_SHARE)) {
        type = 'after';
    } else {
        type = 'inner';
    }
    
    const target = getDropTarget(node, type);
    if (!target) {
        dragOverNode.value = null;
        dropType.value = null;
        return;
    }
    
    event.preventDefault();
    dragOverNode.value = target;
    dropType.value = type;
    emit('node-drag-over', event, target);
}

function onNodeDragEnter(event: DragEvent, node: TreeNode) {
    emit('node-drag-enter', event, node);
}

function onNodeDragLeave(event: DragEvent, node: TreeNode) {
    if (dragOverNode.value?.id === node.id) {
        dragOverNode.value = null;
        dropType.value = null;
    }
    emit('node-drag-leave', event, node);
}

function onNodeDragEnd(event: DragEvent, node: TreeNode) {
    resetDrag()
    emit('node-drag-end', event, node);
}

function onNodeDrop(event: DragEvent, node: TreeNode) {
    const source = currentDragSource.value;
    const type = dropType.value;
    if (!props.draggable || !source || dragOverNode.value?.id !== node.id || !type) return;

    const target = getDropTarget(node, type);
    resetDrag()
    if (!target) return;

    const nodes = localNodes.value;
    const nextNodes = moveNode(nodes, source.id, target.id, type);
    if (nextNodes === nodes) return;

    event.preventDefault();
    emit('node-drop', event, target, type);
    localNodes.value = nextNodes;
    if (type === 'inner' && !expandedIds.value.has(target.id)) toggleExpand(target.id)
    emitNodesUpdate();
}

function filter(query: string) {
    if (!props.filterable) return;
    filterExpansionOverrides.value.clear();
    filterQuery.value = query;
    reportExpandedChange(expandedIds.value);
}

provide(TREE_CHECK_STATES_KEY, checkStates)
provide(TREE_FILTER_VISIBLE_IDS_KEY, filterVisibleIds)
provide(TREE_TAB_STOP_ID_KEY, tabStopId)
provide('TreeViewContext', {
    lazy: computed(() => props.lazy),
    retryOnError: computed(() => props.retryOnError),
    loadingKeys,
    failedKeys,
    canDrag,
    draggedNode,
    dragOverNode,
    dropType,
    triggerLoad,
    onNodeDragStart,
    onNodeDragOver,
    onNodeDragEnter,
    onNodeDragLeave,
    onNodeDragEnd,
    onNodeDrop,
});

function reloadNode(nodeKey: string) {
    const node = nodesById.value.get(nodeKey)
    if (!node) return
    clearLoad(nodeKey)
    node.loaded = false
    node.loading = false
    node.children = undefined
    failedKeys.value.delete(nodeKey)
    emitNodesUpdate()
    if (props.lazy && props.load) {
        triggerLoad(node)
    }
}

defineExpose({
    filter,
    reloadNode,
});

const rootClass = computed(() => cn(queryContainerGrid, props.class));
</script>

<template>
    <div
        ref="treeRootRef"
        :class="rootClass"
        role="tree"
        :aria-label="t('treeView.fileTree')"
    >
        <div class="@container/tree flex min-w-0 flex-col gap-0.5" :class="panelContainerSize">
            <TreeViewNode
                v-for="node in localNodes"
                :key="node.id"
                :node="node"
                :selected-id="modelValue"
                :expanded-ids="expandedIds"
                :depth="0"
                :selection-mode="selectionMode"
                :checked-ids="checkedSet"
                :disabled="node.disabled ?? false"
                :highlighted-id="pointerHighlightedId"
                @toggle="toggleExpand"
                @select="selectNode"
                @check="toggleCheck"
                @focus-prev="handleFocusPrev"
                @focus-next="handleFocusNext"
                @focus-parent="handleFocusParent"
                @focus-first-child="handleFocusFirstChild"
                @focus-first="handleFocusFirst"
                @focus-last="handleFocusLast"
                @pointer-enter="handleNodePointerEnter"
                @pointer-leave="handleNodePointerLeave"
            />
        </div>
    </div>
</template>
