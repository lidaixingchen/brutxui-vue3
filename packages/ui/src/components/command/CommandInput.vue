<script setup lang="ts">
import { computed, ref, watch, type InputHTMLAttributes } from 'vue'
import type { ClassValue } from 'clsx'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { resolveFieldName, type FieldNameAttributes } from '@/lib/field-attributes'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { createSelectionKeyTarget } from '@/lib/selection-key-target'
import { useLocale } from '@/composables/useLocale'
import { Search } from '@lucide/vue'
import { commandInputWrapperVariants } from './command-variants'
import { injectCommandRootContext } from './command-context'
import { ListboxFilter } from 'reka-ui'

defineOptions({ inheritAttrs: false })

interface CommandInputProps extends /* @vue-ignore */ FieldNameAttributes {
    id?: string
    ariaLabel?: string
    ariaLabelledby?: string
    modelValue?: string
    placeholder?: string
    class?: ClassValue
}

const props = withDefaults(defineProps<CommandInputProps>(), {
    id: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    modelValue: undefined,
    placeholder: undefined,
    class: undefined,
})

const { t } = useLocale()
const rootContext = injectCommandRootContext()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('command.placeholder'))
const inputId = computed(() => props.id?.trim() || undefined)
const nameAttrs = computed(() => resolveFieldName(props, inputId.value ? undefined : t('command.searchLabel')))
const controls = computed(() => [...rootContext.listIds.value].join(' ') || undefined)

const emit = defineEmits<{
    'update:modelValue': [value: string]
    keydown: [event: KeyboardEvent]
}>()

const SearchInput = createSelectionKeyTarget('input', event => {
    emit('keydown', event)
    if (!canHandleSelectionKey(event, 'search')) return false
    rootContext.handleSearchKeydown(event)
    return !event.defaultPrevented
})

// 初始化以 props.modelValue 为准，缺失时回退到共享 filterSearch，覆盖「重挂载时输入框与过滤状态失步」的场景
const searchValue = ref(props.modelValue ?? rootContext.filterSearch.value)

function applyFilterSearch(val: string) {
    rootContext.filterSearch.value = val
}

// 父级 v-model 驱动：只回写 searchValue，由下方 watcher 同步到 filterSearch，不再向父组件回 emit
watch(() => props.modelValue, (val) => {
    const next = val ?? ''
    if (next !== searchValue.value) searchValue.value = next
})

// searchValue 是唯一写入口：变化时同步 filterSearch
watch(searchValue, (val) => {
    applyFilterSearch(val)
})

// 共享过滤状态被外部重置（如选中命令后经 Command 暴露的 filterSearch 清空搜索）时回写输入框，
// 并同步 emit 到父级 v-model，保证受控组件双向绑定不失步；
// 与 props.modelValue 的回写去重：父驱动回写路径中 searchValue 已等于 next、不进入分支，避免回环
watch(rootContext.filterSearch, (val) => {
    const next = val ?? ''
    if (next !== searchValue.value) {
        searchValue.value = next
        emit('update:modelValue', next)
    }
})

applyFilterSearch(searchValue.value)

function handleFilterInput(value: string) {
    searchValue.value = value
    // 仅在真正的用户输入处 emit，避免父驱动更新被再次回显形成多余事件
    emit('update:modelValue', value)
}

function filterAttrs(attrs: Record<string, unknown>) {
    return {
        id: inputId.value,
        title: nameAttrs.value ? undefined : t('command.searchLabel'),
        ...attrs,
        ...nameAttrs.value,
        placeholder: resolvedPlaceholder.value,
        role: 'searchbox',
        'aria-autocomplete': 'list',
        'aria-controls': controls.value,
    } satisfies NativeElementAttributes<InputHTMLAttributes>
}

const wrapperClasses = computed(() =>
    cn(commandInputWrapperVariants())
)

const inputClasses = computed(() =>
    cn(
        'flex h-full w-full min-w-0 bg-transparent py-3',
        'text-sm font-bold text-brutal-fg placeholder:text-brutal-placeholder',
        'outline-none',
        'disabled:cursor-not-allowed disabled:opacity-50',
        props.class
    )
)
</script>

<template>
    <div :class="wrapperClasses" v-bind="{ 'data-slot': 'command-input' }">
        <slot name="icon">
            <Search class="size-5 shrink-0 stroke-[3] text-brutal-muted-foreground" aria-hidden="true" />
        </slot>
        <ListboxFilter
            v-bind="filterAttrs($attrs)"
            :as="SearchInput"
            :model-value="searchValue"
            :class="inputClasses"
            @update:model-value="handleFilterInput"
        />
    </div>
</template>
