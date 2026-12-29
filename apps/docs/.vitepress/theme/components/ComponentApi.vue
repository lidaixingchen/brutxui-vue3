<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { Search } from '@lucide/vue'
import { Button, Input, Select, SelectContent, SelectItem, SelectTrigger } from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'
import { getApiComponentAnchors, getApiFactoryInstanceLabel, getApiKindTableAnchorId, getApiMemberAnchorId, getApiMemberTypeAnchorId } from '../../api-member-search'
import { API_KINDS, type ApiGroup, type ApiKind, type ApiMember } from '../../api-types'
import { API_ANCHOR_NAVIGATION_EVENT } from '../lib/api-anchor-navigation'
import ComponentApiMember from './ComponentApiMember.vue'
import ComponentName from './ComponentName.vue'
import {
    findApiComponent,
    getApiComponentAnchorId,
    getApiKindAnchorId,
    matchesApiMember,
    matchesApiName,
    type ComponentApiColumns,
    type ComponentApiMemberLabels,
} from './component-api-view'

type ApiSelection = ApiKind | 'all'
const NATIVE_GROUPS = ['html', 'aria', 'events'] as const
type NativeGroup = typeof NATIVE_GROUPS[number]
type CopyState = 'idle' | 'copied' | 'failed'

interface ComponentApiLabels {
    title: string
    search: string
    searchPlaceholder: string
    componentFilter: string
    allComponents: string
    kindFilter: string
    kinds: Record<ApiSelection, string>
    matchCount: string
    nativeGroups: Record<NativeGroup, string>
    nameColumn: string
    descriptionColumn: string
    typeColumn: string
    signatureColumn: string
    defaultColumn: string
    noMetadata: string
    noApi: string
    missingSubcomponent: string
    noSearchMatches: string
    noKindMatches: string
    clearFilters: string
}

interface Props {
    name: string
    data: ApiGroup
    subcomponent?: string
    defaultTab?: ApiSelection
    instance?: string
}

const props = withDefaults(defineProps<Props>(), {
    subcomponent: undefined,
    defaultTab: 'all',
    instance: undefined,
})

const labels = computed(() => getLabels(props.data.locale))
const searchId = 'component-api-search-' + useId()
const rootElement = ref<HTMLElement | null>(null)
const searchInput = ref<InstanceType<typeof Input> | null>(null)
const categoryFilter = ref<HTMLElement | null>(null)
const searchQuery = ref('')
const activeKind = ref<ApiSelection>('all')
const selectedComponentId = ref('all')
const nativeGroupStates = ref(new Map<string, boolean>())
const collapsedSections = ref(new Set<string>())
const copyStates = ref<Record<string, CopyState>>({})
const isHydrated = ref(false)
const copyTimers = new Map<string, ReturnType<typeof setTimeout>>()
const copyOperations = new Map<string, number>()
let pageGeneration = 0
let pendingHashTarget = ''

const isNameResolved = computed(() => matchesApiName(props.name, props.data))
const fixedComponent = computed(() => props.subcomponent ? findApiComponent(props.data.components, props.subcomponent) : undefined)

const baseComponents = computed(() => {
    if (!isNameResolved.value) return []
    if (props.subcomponent) return fixedComponent.value ? [fixedComponent.value] : []
    return props.data.components
})

const scopedComponents = computed(() => {
    if (selectedComponentId.value === 'all') return baseComponents.value
    return baseComponents.value.filter(component => component.id === selectedComponentId.value)
})

const availableKinds = computed(() => API_KINDS.filter(kind =>
    scopedComponents.value.some(component => component.members.some(member => member.kind === kind)),
))

const allScopedMembers = computed(() => scopedComponents.value.flatMap(component =>
    component.members.map(member => ({ component, member, anchorId: getApiMemberAnchorId(member, props.instance) })),
))

const apiAnchors = computed(() => baseComponents.value.flatMap(component => getApiComponentAnchors(component, props.instance)))

const searchMatchedMembers = computed(() => allScopedMembers.value.filter(({ member }) =>
    matchesApiMember(member, searchQuery.value, props.data.locale),
))

const kindCounts = computed<Record<ApiKind, number>>(() => Object.fromEntries(
    API_KINDS.map(kind => [kind, searchMatchedMembers.value.filter(item => item.member.kind === kind).length]),
) as Record<ApiKind, number>)

const visibleMembers = computed(() => activeKind.value === 'all'
    ? searchMatchedMembers.value
    : searchMatchedMembers.value.filter(item => item.member.kind === activeKind.value),
)

const hasMembersInScope = computed(() => scopedComponents.value.some(component => component.members.length > 0))
const isSubcomponentMissing = computed(() => !!props.subcomponent && !!isNameResolved.value && !fixedComponent.value)
const isEmptyApi = computed(() => isNameResolved.value && !isSubcomponentMissing.value && !hasMembersInScope.value)
const showSearchEmpty = computed(() => hasMembersInScope.value && searchQuery.value.trim().length > 0 && searchMatchedMembers.value.length === 0)
const showKindEmpty = computed(() => hasMembersInScope.value && !showSearchEmpty.value && visibleMembers.value.length === 0)
const showComponentName = computed(() => props.data.components.length > 1)

function getNativeGroup(member: ApiMember): NativeGroup | undefined {
    if (member.kind !== 'props' || member.origin !== 'fallthrough') return
    if (member.name.startsWith('aria-')) return 'aria'
    if (/^on[A-Z]/.test(member.name)) return 'events'
    return 'html'
}

function isNativeGroupOpen(id: string) {
    return nativeGroupStates.value.get(id) ?? !!searchQuery.value.trim()
}

function syncNativeGroup(event: Event) {
    const details = event.currentTarget as HTMLDetailsElement
    const id = details.dataset.nativeGroup
    if (id) nativeGroupStates.value.set(id, details.open)
}

const componentSections = computed(() => scopedComponents.value.map(component => {
    const kinds = API_KINDS.map(kind => {
        const sectionId = getApiKindAnchorId(component, kind, props.instance)
        const members = searchMatchedMembers.value.filter(item =>
            item.component.id === component.id &&
            item.member.kind === kind &&
            (activeKind.value === 'all' || activeKind.value === kind),
        )
        const groups = [undefined, ...NATIVE_GROUPS].map(native => ({
            id: native ? `${sectionId}-${native}` : sectionId,
            native,
            members: members.filter(item => getNativeGroup(item.member) === native),
        })).filter(group => group.members.length > 0)
        return {
            kind,
            sectionId,
            tableId: getApiKindTableAnchorId(sectionId),
            columns: {
                name: labels.value.nameColumn,
                type: kind === 'props' ? labels.value.typeColumn : labels.value.signatureColumn,
                defaultValue: labels.value.defaultColumn,
                description: labels.value.descriptionColumn,
            } satisfies ComponentApiColumns,
            members,
            groups,
        }
    }).filter(section => section.members.length > 0)

    return {
        component,
        headingId: getApiComponentAnchorId(component, props.instance),
        kinds,
    }
}).filter(section => section.kinds.length > 0))

const visibleCountText = computed(() => labels.value.matchCount.replace('{count}', String(visibleMembers.value.length)))

function getLabels(locale: ApiGroup['locale']): ComponentApiLabels {
    if (locale === 'en') {
        return {
            title: 'API reference',
            search: 'Search API members',
            searchPlaceholder: 'Search names, types, or descriptions',
            componentFilter: 'Filter by component',
            allComponents: 'All components',
            kindFilter: 'Filter by category',
            kinds: { all: 'All', props: 'Props', events: 'Events', slots: 'Slots', exposes: 'Exposes' },
            matchCount: '{count} matching API members',
            nativeGroups: { html: 'HTML attributes', aria: 'ARIA attributes', events: 'Native events' },
            nameColumn: 'Name',
            descriptionColumn: 'Description',
            typeColumn: 'Type',
            signatureColumn: 'Signature or type',
            defaultColumn: 'Default',
            noMetadata: 'API metadata could not be resolved for “{name}”.',
            noApi: 'This component group has no API members yet.',
            missingSubcomponent: 'The requested component “{name}” is not part of this API group.',
            noSearchMatches: 'No API members match “{query}”.',
            noKindMatches: 'No members in this category match the current filters.',
            clearFilters: 'Clear filters',
        }
    }

    return {
        title: 'API 参考',
        search: '搜索 API 成员',
        searchPlaceholder: '搜索名称、类型或说明',
        componentFilter: '按组件筛选',
        allComponents: '全部组件',
        kindFilter: '按分类筛选',
        kinds: { all: '全部', props: '属性', events: '事件', slots: '插槽', exposes: '暴露成员' },
        matchCount: '匹配 {count} 项 API 成员',
        nativeGroups: { html: 'HTML 属性', aria: 'ARIA 属性', events: '原生事件' },
        nameColumn: '名称',
        descriptionColumn: '说明',
        typeColumn: '类型',
        signatureColumn: '签名或类型',
        defaultColumn: '默认值',
        noMetadata: '无法解析“{name}”的 API 元数据。',
        noApi: '此组件组暂时没有 API 成员。',
        missingSubcomponent: '组件“{name}”不属于此 API 组。',
        noSearchMatches: '没有匹配“{query}”的 API 成员。',
        noKindMatches: '当前分类中没有符合筛选条件的成员。',
        clearFilters: '清空筛选',
    }
}

const memberLabels = computed<ComponentApiMemberLabels>(() => {
    const factoryInstance = getApiFactoryInstanceLabel(props.data.locale)
    if (props.data.locale === 'en') {
        return {
            required: 'Required',
            nullable: 'Nullable',
            readonly: 'Readonly',
            notDeclared: 'Not declared',
            details: 'Details',
            rawType: 'Declared type',
            defaultDetails: 'Default value details',
            declaration: 'Declaration',
            resolution: 'Resolved value',
            resolutionExpression: 'Resolution expression',
            fallback: 'Runtime fallback',
            fallbackExplanation: 'Applied by the component under the documented runtime conditions.',
            factoryInstance,
            source: 'Source',
            typeReferences: 'Referenced types',
            typeReferenceDefinition: 'Type definition',
            locateTypeReference: 'Locate {name} type definition',
            copyName: 'Copy member name',
            copyType: 'Copy full type',
            copied: 'Copied',
            copyFailed: 'Copy failed',
            typeLiterals: 'Literal values',
        }
    }

    return {
        required: '必填',
        nullable: '可空',
        readonly: '只读',
        notDeclared: '未声明默认值',
        details: '详情',
        rawType: '声明类型',
        defaultDetails: '默认值详情',
        declaration: '声明',
        resolution: '解析值',
        resolutionExpression: '解析表达式',
        fallback: '运行时回退',
        fallbackExplanation: '组件在说明的运行条件下采用此回退值。',
        factoryInstance,
        source: '来源',
        typeReferences: '关联类型',
        typeReferenceDefinition: '类型定义',
        locateTypeReference: '定位 {name} 类型定义',
        copyName: '复制成员名称',
        copyType: '复制完整类型',
        copied: '已复制',
        copyFailed: '复制失败',
        typeLiterals: '字面量',
    }
})

function isSectionExpanded(sectionId: string): boolean {
    return !collapsedSections.value.has(sectionId)
}

function toggleSection(sectionId: string) {
    const next = new Set(collapsedSections.value)
    if (next.has(sectionId)) next.delete(sectionId)
    else next.add(sectionId)
    collapsedSections.value = next
}

function applyDefaultKind() {
    const requestedKind = props.defaultTab
    activeKind.value = requestedKind && requestedKind !== 'all' && availableKinds.value.includes(requestedKind)
        ? requestedKind
        : 'all'
}

function resetFilters() {
    searchQuery.value = ''
    selectedComponentId.value = 'all'
    activeKind.value = 'all'
}

function clearFilters() {
    resetFilters()
    searchInput.value?.focus()
}

async function showAllKinds() {
    activeKind.value = 'all'
    await nextTick()
    categoryFilter.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
}

function clearCopyTimer(key: string) {
    const timer = copyTimers.get(key)
    if (timer) clearTimeout(timer)
    copyTimers.delete(key)
}

async function copyToClipboard(text: string, key: string) {
    clearCopyTimer(key)
    const generation = pageGeneration
    const operation = (copyOperations.get(key) ?? 0) + 1
    copyOperations.set(key, operation)

    try {
        if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
            throw new Error('Clipboard API unavailable')
        }
        await navigator.clipboard.writeText(text)
        if (generation !== pageGeneration || copyOperations.get(key) !== operation) return
        copyStates.value = { ...copyStates.value, [key]: 'copied' }
    } catch {
        if (generation !== pageGeneration || copyOperations.get(key) !== operation) return
        copyStates.value = { ...copyStates.value, [key]: 'failed' }
    }

    copyTimers.set(key, setTimeout(() => {
        if (generation !== pageGeneration || copyOperations.get(key) !== operation) return
        const next = { ...copyStates.value }
        delete next[key]
        copyStates.value = next
        copyTimers.delete(key)
        copyOperations.delete(key)
    }, COPY_FEEDBACK_DURATION_MS))
}

function clearCopyFeedback() {
    pageGeneration += 1
    copyOperations.clear()
    for (const timer of copyTimers.values()) clearTimeout(timer)
    copyTimers.clear()
}

function decodeHash(value: string): string {
    const raw = value.startsWith('#') ? value.slice(1) : value
    try {
        return decodeURIComponent(raw)
    } catch {
        return raw
    }
}

function matchesHash(anchor: string, hash: string): boolean {
    return anchor === hash || decodeHash(anchor) === hash
}

function revealHashTarget(): boolean {
    if (typeof window === 'undefined' || !window.location.hash) return false
    const hash = decodeHash(window.location.hash)
    const targetId = apiAnchors.value.find(anchor => matchesHash(anchor, hash))
    if (!targetId) return false
    if (pendingHashTarget === targetId) return true
    pendingHashTarget = targetId

    resetFilters()
    collapsedSections.value = new Set()

    void nextTick(async () => {
        if (pendingHashTarget !== targetId) return
        const target = document.getElementById(targetId)
        const nativeGroup = target?.closest<HTMLElement>('[data-native-group]')?.dataset.nativeGroup
        if (nativeGroup) {
            nativeGroupStates.value.set(nativeGroup, true)
            await nextTick()
            if (pendingHashTarget !== targetId) return
        }
        pendingHashTarget = ''
        if (!target) return

        let ancestor: HTMLElement | null = target
        while (ancestor) {
            if (ancestor.tagName === 'DETAILS') (ancestor as HTMLDetailsElement).open = true
            ancestor = ancestor.parentElement
        }
        target.focus({ preventScroll: true })
        const targetTop = window.scrollY + target.getBoundingClientRect().top - HASH_TARGET_TOP_OFFSET_PX
        if (Math.abs(targetTop - window.scrollY) > HASH_TARGET_SCROLL_THRESHOLD_PX) {
            window.scrollTo({ top: Math.max(0, targetTop), behavior: 'auto' })
        }
    })
    return true
}

function resetPageState() {
    nativeGroupStates.value.clear()
    for (const details of rootElement.value?.querySelectorAll<HTMLDetailsElement>('details[open]') ?? []) {
        details.open = false
    }
    resetFilters()
    collapsedSections.value = new Set()
    copyStates.value = {}
    clearCopyFeedback()

    if (isHydrated.value) {
        if (!revealHashTarget()) applyDefaultKind()
    }
}

function handleHashChange() {
    if (!revealHashTarget()) return
}

watch(
    () => [props.name, props.data, props.data.id, props.data.locale, props.subcomponent, props.defaultTab, props.instance] as const,
    resetPageState,
)

watch(searchQuery, () => nativeGroupStates.value.clear())

watch(selectedComponentId, () => {
    if (activeKind.value !== 'all' && !availableKinds.value.includes(activeKind.value)) activeKind.value = 'all'
})

onMounted(() => {
    isHydrated.value = true
    window.addEventListener('hashchange', handleHashChange)
    window.addEventListener('popstate', handleHashChange)
    window.addEventListener(API_ANCHOR_NAVIGATION_EVENT, handleHashChange)
    if (!revealHashTarget()) applyDefaultKind()
})

onBeforeUnmount(() => {
    window.removeEventListener('hashchange', handleHashChange)
    window.removeEventListener('popstate', handleHashChange)
    window.removeEventListener(API_ANCHOR_NAVIGATION_EVENT, handleHashChange)
    clearCopyFeedback()
})

const COPY_FEEDBACK_DURATION_MS = 1800
const HASH_TARGET_TOP_OFFSET_PX = 96
const HASH_TARGET_SCROLL_THRESHOLD_PX = 4
</script>

<template>
    <section ref="rootElement" class="component-api-root vp-raw my-8 overflow-hidden border-3 border-brutal rounded-brutal bg-brutal-bg text-brutal-fg shadow-brutal" :aria-label="labels.title">
        <div v-if="!isNameResolved" class="p-5" role="status">
            <p class="font-bold">{{ labels.noMetadata.replace('{name}', props.name) }}</p>
        </div>
        <div v-else-if="isSubcomponentMissing" class="p-5" role="status">
            <p class="font-bold">{{ labels.missingSubcomponent.replace('{name}', props.subcomponent || '') }}</p>
        </div>
        <div v-else-if="isEmptyApi" class="p-5" role="status">
            <p class="font-bold">{{ labels.noApi }}</p>
        </div>
        <template v-else>
            <div v-if="isHydrated" class="component-api-controls flex flex-wrap items-end gap-3 border-b-2 border-brutal bg-brutal-muted px-4 py-3 sm:px-5">
                <div class="component-api-search min-w-0 grow basis-48">
                    <label :for="searchId" class="mb-1 block text-sm font-bold">{{ labels.search }}</label>
                    <Input
                        :id="searchId"
                        ref="searchInput"
                        v-model="searchQuery"
                        type="search"
                        size="sm"
                        :prefix-icon="Search"
                        :placeholder="labels.searchPlaceholder"
                        clearable
                    />
                </div>
                <div v-if="showComponentName && !props.subcomponent" class="component-api-filter min-w-0 max-w-full basis-56">
                    <label :for="searchId + '-component-trigger'" class="mb-1 block text-sm font-bold">{{ labels.componentFilter }}</label>
                    <Select
                        :key="props.data.locale"
                        :model-value="selectedComponentId"
                        @update:model-value="selectedComponentId = $event ?? 'all'"
                    >
                        <SelectTrigger
                            :id="searchId + '-component-trigger'"
                            :title="labels.componentFilter"
                            class="component-api-select-trigger h-auto min-h-9 min-w-0 gap-2 px-3 py-1 text-start text-sm shadow-none [&>span]:line-clamp-none [&>span]:min-w-0 [&>span]:wrap-anywhere [&>div]:shrink-0 focus-visible:ring-2 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden"
                        >
                            <SelectValue v-slot="{ selectedLabel }" :placeholder="labels.allComponents">
                                <ComponentName :name="selectedLabel[0] ?? labels.allComponents" />
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">{{ labels.allComponents }}</SelectItem>
                            <SelectItem v-for="component in props.data.components" :key="component.id" :value="component.id">
                                <ComponentName :name="component.name" />
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <p class="component-api-match-count ml-auto text-sm font-bold text-brutal-muted-foreground" role="status" aria-live="polite">
                    {{ visibleCountText }}
                </p>
            </div>
            <nav v-if="isHydrated" ref="categoryFilter" class="component-api-category-filter flex flex-wrap gap-1 border-b-2 border-brutal px-3 py-2" :aria-label="labels.kindFilter">
                <Button size="sm" variant="ghost" class="component-api-category-button min-h-8 px-3 py-0.5" :aria-pressed="activeKind === 'all'" @click="activeKind = 'all'">
                    {{ labels.kinds.all }} <span class="component-api-category-count">{{ searchMatchedMembers.length }}</span>
                </Button>
                <Button v-for="kind in availableKinds" :key="kind" size="sm" variant="ghost" class="component-api-category-button min-h-8 px-3 py-0.5" :aria-pressed="activeKind === kind" @click="activeKind = kind">
                    {{ labels.kinds[kind] }} <span class="component-api-category-count">{{ kindCounts[kind] }}</span>
                </Button>
            </nav>

            <div v-if="showSearchEmpty" class="p-6 text-center" role="status">
                <p class="font-bold wrap-anywhere">{{ labels.noSearchMatches.replace('{query}', searchQuery.trim()) }}</p>
                <Button size="sm" variant="outline" class="mt-3 shadow-none" @click="clearFilters">{{ labels.clearFilters }}</Button>
            </div>
            <div v-else-if="showKindEmpty" class="p-6 text-center" role="status">
                <p class="font-bold">{{ labels.noKindMatches }}</p>
                <Button size="sm" variant="outline" class="mt-3 shadow-none" @click="showAllKinds">{{ labels.kinds.all }}</Button>
            </div>
            <div v-else class="divide-y-2 divide-brutal">
                <section v-for="section in componentSections" :id="section.headingId" :key="section.component.id" tabindex="-1" class="component-api-group">
                    <h3 v-if="showComponentName" class="border-b-2 border-brutal bg-brutal-accent px-4 py-2 font-black tracking-tight text-brutal-accent-foreground sm:px-5">
                        <ComponentName :name="section.component.name" />
                    </h3>
                    <section v-for="kindSection in section.kinds" :id="kindSection.sectionId" :key="kindSection.kind" class="component-api-kind">
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            class="component-api-kind-toggle !h-auto w-full justify-between rounded-brutal border-b-2 border-brutal bg-brutal-secondary px-4 py-3 text-left text-base font-black text-brutal-secondary-foreground shadow-none transition-colors hover:bg-brutal-secondary hover:text-brutal-secondary-foreground motion-reduce:transition-none sm:px-5"
                            :aria-expanded="isSectionExpanded(kindSection.sectionId)"
                            :aria-controls="kindSection.tableId"
                            :disabled="!isHydrated"
                            @click="toggleSection(kindSection.sectionId)"
                        >
                            <span class="flex items-center gap-2">
                                <span>{{ labels.kinds[kindSection.kind] }}</span>
                                <span class="component-api-kind-count font-mono text-xs font-bold">{{ kindSection.members.length }}</span>
                            </span>
                            <span v-if="isHydrated" aria-hidden="true">{{ isSectionExpanded(kindSection.sectionId) ? '−' : '+' }}</span>
                        </Button>
                        <div v-show="isSectionExpanded(kindSection.sectionId)" :id="kindSection.tableId">
                            <component
                                :is="group.native ? 'details' : 'div'"
                                v-for="group in kindSection.groups"
                                :key="group.id"
                                :data-native-group="group.native ? group.id : undefined"
                                :open="group.native && isNativeGroupOpen(group.id) ? true : undefined"
                                @toggle="syncNativeGroup"
                            >
                                <summary
                                    v-if="group.native"
                                    class="component-api-native cursor-pointer border-t-2 border-brutal bg-brutal-muted px-4 py-3 font-black text-brutal-fg hover:bg-brutal-accent hover:text-brutal-accent-foreground sm:px-5"
                                >
                                    {{ labels.nativeGroups[group.native] }}
                                    <span class="ms-1 font-mono text-xs font-bold">{{ group.members.length }}</span>
                                </summary>
                                <table
                                    :class="['component-api-table w-full text-left', kindSection.kind === 'props' ? 'component-api-table--props' : 'component-api-table--members']"
                                >
                                    <caption class="sr-only">{{ section.component.name }} — {{ group.native ? labels.nativeGroups[group.native] : labels.kinds[kindSection.kind] }}</caption>
                                    <thead class="bg-brutal-muted text-sm font-bold">
                                        <tr>
                                            <th scope="col">{{ kindSection.columns.name }}</th>
                                            <th scope="col">{{ kindSection.columns.type }}</th>
                                            <th v-if="kindSection.kind === 'props'" scope="col">{{ kindSection.columns.defaultValue }}</th>
                                            <th scope="col">{{ kindSection.columns.description }}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <ComponentApiMember
                                            v-for="item in group.members"
                                            :key="item.anchorId"
                                            :member="item.member"
                                            :columns="kindSection.columns"
                                            :anchor-id="item.anchorId"
                                            :type-id="getApiMemberTypeAnchorId(item.anchorId)"
                                            :name-copy-state="copyStates[item.anchorId + '-name'] || 'idle'"
                                            :type-copy-state="copyStates[item.anchorId + '-type-copy'] || 'idle'"
                                            :labels="memberLabels"
                                            :interactive="isHydrated && (!group.native || isNativeGroupOpen(group.id))"
                                            @copy="copyToClipboard"
                                        />
                                    </tbody>
                                </table>
                            </component>
                        </div>
                    </section>
                </section>
            </div>
        </template>
    </section>
</template>

<style scoped>
.component-api-root {
    --vp-code-color: var(--brutal-fg);
    --component-api-kind-hover-background: color-mix(in srgb, var(--brutal-secondary) 88%, var(--brutal-bg));
    container-name: component-api;
    container-type: inline-size;
    font-size: 0.875rem;
    line-height: 1.5;
}

.component-api-root :deep(a) {
    color: var(--brutal-fg);
}

.component-api-root :deep(code) {
    border: 0;
    border-radius: 0;
    background: transparent;
    padding: 0;
    font-weight: inherit;
    font-size: inherit;
    line-height: inherit;
}

.component-api-root :deep(p),
.component-api-root :deep(summary),
.component-api-root :deep(h4),
.component-api-root :deep(pre),
.component-api-root :deep(dl),
.component-api-root :deep(dd),
.component-api-root :deep(ul) {
    margin: 0;
}

.component-api-root :deep(ul) {
    padding-inline-start: 0;
}

.component-api-root :deep(li + li) {
    margin-block-start: 0.25rem;
}

.component-api-root :deep(.component-api-member-name) {
    font-weight: 700;
}

.component-api-root :deep(.component-api-default-fallback),
.component-api-root :deep(.component-api-factory-note),
.component-api-root :deep(.component-api-source-path) {
    line-height: 1.5;
}

.component-api-category-button,
.component-api-kind-toggle {
    translate: none;
}

.component-api-kind-toggle {
    border-block-start-width: 0;
    border-inline-width: 0;
}

.component-api-kind-toggle:hover {
    background-color: var(--component-api-kind-hover-background);
}

.component-api-kind + .component-api-kind {
    border-block-start: var(--brutal-border-width) solid var(--brutal-border-color);
}

.component-api-category-button[aria-pressed='true'] {
    background: var(--brutal-secondary);
    color: var(--brutal-secondary-foreground);
}

.component-api-category-count {
    font-size: 0.75rem;
}

.component-api-root :deep(.component-api-details-summary) {
    margin: 0;
    padding-block: 0.25rem;
    font-size: 0.75rem;
    line-height: 1.25rem;
}

.component-api-root :deep(.component-api-select-trigger),
.component-api-root :deep(.component-api-select-trigger:hover) {
    --tw-shadow: 0 0 transparent !important;
}

.component-api-native:focus-visible {
    outline: var(--brutal-border-width) solid var(--brutal-ring);
    outline-offset: calc(-1 * var(--brutal-border-width));
}

.component-api-table {
    display: table;
    margin: 0;
    overflow: visible;
    table-layout: fixed;
    border-collapse: collapse;
    border: 0;
    box-shadow: none;
}

.component-api-table th,
.component-api-table :deep(td) {
    min-width: 0;
    overflow-wrap: anywhere;
    border: 0;
    padding: 0.5rem 0.75rem;
    font-size: inherit;
}

.component-api-table :deep(tr) {
    background: transparent;
    border: 0;
}

.component-api-table th {
    border-bottom: 2px solid var(--brutal-border-color);
    padding: 0.625rem 0.75rem;
    text-align: left;
}

.component-api-table--props th:nth-child(1) {
    width: 22%;
}

.component-api-table--props th:nth-child(2) {
    width: 28%;
}

.component-api-table--props th:nth-child(3) {
    width: 17%;
}

.component-api-table--props th:nth-child(4) {
    width: 33%;
}

.component-api-table--members th:nth-child(1) {
    width: 32%;
}

.component-api-table--members th:nth-child(2) {
    width: 28%;
}

.component-api-table--members th:nth-child(3) {
    width: 40%;
}

.component-api-table :deep(.component-api-member-summary + .component-api-member-details-row td) {
    padding: 0 0.75rem 0.5rem;
}

.component-api-table :deep(.component-api-member-details-row + .component-api-member-summary td) {
    border-top: 1px solid color-mix(in srgb, var(--brutal-border-color) 35%, transparent);
}

.component-api-table :deep(.component-api-member-summary),
.component-api-group,
.component-api-kind {
    scroll-margin-top: 6rem;
}

.component-api-details-summary {
    inline-size: fit-content;
}

@container component-api (min-width: 40rem) {
    .component-api-root :deep(.component-api-details-content) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .component-api-root :deep(.component-api-detail-source) {
        grid-column: 1 / -1;
    }
}

@container component-api (max-width: 40rem) {
    .component-api-table,
    .component-api-table tbody {
        display: block;
        width: 100%;
    }

    .component-api-table thead {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }

    .component-api-table :deep(tr.component-api-member-summary) {
        display: block;
        margin-block-start: 0.5rem;
        border-block-start: 1px solid color-mix(in srgb, var(--brutal-border-color) 35%, transparent);
    }

    .component-api-table :deep(tr.component-api-member-details-row) {
        display: block;
        width: 100%;
    }

    .component-api-table :deep(tr.component-api-member-summary td) {
        display: grid;
        grid-template-columns: minmax(5rem, 22%) minmax(0, 1fr);
        gap: 0.75rem;
        border: 0;
        padding-block: 0.5rem;
    }

    .component-api-table :deep(tr.component-api-member-summary td::before) {
        content: attr(data-label);
        color: var(--brutal-muted-foreground);
        font-size: 0.75rem;
        font-weight: 700;
    }

    .component-api-table :deep(tr.component-api-member-summary .component-api-name-cell) {
        display: block;
    }

    .component-api-table :deep(tr.component-api-member-summary .component-api-name-cell::before) {
        content: none;
    }

    .component-api-table :deep(tr.component-api-member-details-row td) {
        display: block;
        width: 100%;
        padding-inline: 0.75rem;
    }

    .component-api-table :deep(.component-api-member-summary + .component-api-member-details-row td) {
        padding-block-end: 0.75rem;
    }
}

@container component-api (max-width: 20rem) {
    .component-api-table :deep(tr.component-api-member-summary td) {
        grid-template-columns: minmax(0, 1fr);
        gap: 0.25rem;
    }
}
</style>
