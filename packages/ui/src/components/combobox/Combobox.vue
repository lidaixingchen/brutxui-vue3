<script setup lang="ts">
import { computed, ref, useId, watch, type ComputedRef } from 'vue'
import { Check, ChevronsUpDown } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { buttonVariants } from '../button/button-variants'
import { comboboxTriggerVariants, comboboxContentVariants, comboboxCheckboxVariants } from './combobox-variants'
import { PopoverRoot } from 'reka-ui'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import PopoverContent from '../popover/PopoverContent.vue'
import Command from '../command/Command.vue'
import CommandInput from '../command/CommandInput.vue'
import CommandList from '../command/CommandList.vue'
import CommandEmpty from '../command/CommandEmpty.vue'
import CommandGroup from '../command/CommandGroup.vue'
import CommandItem from '../command/CommandItem.vue'
import { provideCommandSelectionContext } from '../command/command-context'
import Spinner from '../spinner/Spinner.vue'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useSelectionPanelName } from '@/lib/selection-panel-name'
import { useLocale } from '@/composables/useLocale'
import { useSelectionOpen } from '@/composables/useSelectionOpen'
import { useSelectableTrigger } from '@/composables/useSelectableTrigger'
import { useSelectionDisplayText } from '@/composables/useSelectionDisplayText'

import { type ComboboxOption } from './combobox-types'

interface ComboboxProps {
    options: ComboboxOption[]
    modelValue?: string | string[]
    multiple?: boolean
    open?: boolean
    placeholder?: string
    searchPlaceholder?: string
    emptyText?: string
    disabled?: boolean
    loading?: boolean
    creative?: boolean
    maxDisplay?: number
    id?: string
    ariaLabel?: string
    ariaLabelledby?: string
    class?: string
    iconSize?: IconSize
}

const props = withDefaults(defineProps<ComboboxProps>(), {
    modelValue: undefined,
    multiple: false,
    open: undefined,
    placeholder: undefined,
    searchPlaceholder: undefined,
    emptyText: undefined,
    disabled: false,
    loading: false,
    creative: false,
    maxDisplay: 3,
    id: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    class: undefined,
    iconSize: 'md',
})

const { t } = useLocale()

const resolvedAriaLabelledby = computed(() => props.ariaLabelledby?.trim() || undefined)
const resolvedAriaLabel = computed(() => resolvedAriaLabelledby.value
    ? undefined
    : props.ariaLabel?.trim() || undefined
)

const resolvedPlaceholder = computed(() =>
    props.placeholder ?? (props.multiple ? t('combobox.multiPlaceholder') : t('combobox.placeholder'))
)
const resolvedSearchPlaceholder = computed(() => props.searchPlaceholder ?? t('combobox.searchPlaceholder'))
const resolvedEmptyText = computed(() => props.emptyText ?? t('combobox.emptyText'))

const emit = defineEmits<{
    'update:modelValue': [value: string | string[] | undefined]
    'update:open': [value: boolean]
    'create': [value: string]
}>()

const { open, handleTriggerArrow } = useSelectionOpen({
    openProp: () => props.open,
    disabled: () => props.disabled,
    emitUpdateOpen: value => emit('update:open', value),
})
const searchQuery = ref('')

const selectedValueSet: ComputedRef<ReadonlySet<string>> = computed((): ReadonlySet<string> => {
    if (!props.multiple || !Array.isArray(props.modelValue)) return new Set<string>()
    return new Set<string>(props.modelValue)
})

const selectedOptions = computed(() => {
    if (props.multiple) {
        return props.options.filter((option: ComboboxOption): boolean => selectedValueSet.value.has(option.value))
    }
    const found = props.options.find((o) => o.value === props.modelValue)
    return found ? [found] : []
})

const displayText = useSelectionDisplayText({
    selectedItems: selectedOptions,
    placeholder: resolvedPlaceholder,
    multiple: () => props.multiple,
    maxDisplay: () => props.maxDisplay,
    // 不传 getLabel：defaultGetLabel 对非字符串/缺失 label 已安全兜底（返回 ''），
    // 传 (option) => option.label 会绕过该兜底，运行时 label 异常时直接抛错
    formatList: (labels) => labels.join(', '),
    formatCount: (count) => t('combobox.selectedCount', { count }),
})

const filteredOptions = computed(() => {
    if (!searchQuery.value) return props.options
    const query = searchQuery.value.trim().toLowerCase()
    // label 的 string 类型仅编译期保证，异步/第三方数据运行时可能缺失或非字符串：
    // String(option.label ?? '') 兜底，避免调用 .toLowerCase() 抛 TypeError 致组件崩溃
    return props.options.filter((option) =>
        String(option.label ?? '').toLowerCase().includes(query)
    )
})

const showCreateItem = computed(() =>
    props.creative && filteredOptions.value.length === 0 && !!searchQuery.value.trim()
)

const emptySelection: string[] = []
provideCommandSelectionContext(value => !showCreateItem.value && isSelected(value))

const createItemLabel = computed(() =>
    t('combobox.create', { query: searchQuery.value.trim() })
)

const { triggerClasses } = useSelectableTrigger<string | string[]>({
    modelValue: () => props.modelValue,
    baseClass: ({ hasValue }) => cn(
        buttonVariants({ variant: 'default' }),
        comboboxTriggerVariants({ hasValue })
    ),
    class: () => props.class,
    emptyClass: false,
})
const triggerIdAttrs = computed(() => props.id?.trim() ? { id: props.id.trim() } : {})

const contentClasses = comboboxContentVariants()

const checkboxSelectedClasses = comboboxCheckboxVariants({ selected: true })
const checkboxUnselectedClasses = comboboxCheckboxVariants({ selected: false })
const checkSelectedClasses = computed(() => cn(iconSizeVariants({ size: 'sm' }), 'stroke-[3]'))
const checkUnselectedClasses = computed(() => cn(iconSizeVariants({ size: 'sm' }), 'opacity-0'))
const checkIconClasses = computed(() => cn(iconSizeVariants({ size: 'sm' }), 'stroke-[3]'))

const triggerIconClasses = computed(() =>
    cn('shrink-0 opacity-50 stroke-[3]', iconSizeVariants({ size: props.iconSize }))
)

const contentId = `combobox-content-${useId()}`

function isSelected(optionValue: string): boolean {
    if (props.multiple) {
        return selectedValueSet.value.has(optionValue)
    }
    return props.modelValue === optionValue
}

function handleSelect(value: string) {
    if (props.multiple) {
        const current = Array.isArray(props.modelValue) ? props.modelValue : []
        const newValue = current.includes(value)
            ? current.filter((v) => v !== value)
            : [...current, value]
        emit('update:modelValue', newValue)
    } else {
        emit('update:modelValue', value === props.modelValue ? undefined : value)
        open.value = false
        searchQuery.value = ''
    }
}

// creative 契约：组件只 emit 'create'，由父组件在回调中把新选项加入 options 并同步 modelValue
// （见 docs 常见问题）。这里对查询文本去首尾空格，避免创建出带脏空格的 value/label；
// 多选模式不自动合并 modelValue 也源于此——新选项的 value 由父组件决定，可能与文本不同
function handleCreate() {
    const value = searchQuery.value.trim()
    if (!value) return
    emit('create', value)
    if (!props.multiple) {
        open.value = false
    }
    searchQuery.value = ''
}

watch(open, (isOpen) => {
    if (!isOpen) {
        searchQuery.value = ''
    }
})

const triggerRef = ref<HTMLElement | null>(null)
const panelName = useSelectionPanelName(triggerRef, open, () => t('combobox.placeholder'))

function focusTrigger(): void {
    triggerRef.value?.focus()
}

defineExpose({
    open,
    searchQuery,
    selectedValue: computed(() => props.modelValue),
    focus: () => triggerRef.value?.focus(),
})
</script>

<template>
    <PopoverRoot v-model:open="open">
        <PopoverTrigger :id="id" as-child>
            <button
                ref="triggerRef"
                v-bind="triggerIdAttrs"
                type="button"
                role="combobox"
                :aria-expanded="open"
                :aria-controls="open ? contentId : undefined"
                :title="resolvedAriaLabelledby || resolvedAriaLabel ? undefined : resolvedPlaceholder"
                :aria-labelledby="resolvedAriaLabelledby"
                :aria-label="resolvedAriaLabel"
                aria-haspopup="listbox"
                :disabled="disabled"
                :class="triggerClasses"
                @click="focusTrigger"
                @keydown="handleTriggerArrow"
            >
                <span class="min-w-0 flex-1 truncate text-start">{{ displayText }}</span>
                <ChevronsUpDown :class="triggerIconClasses" />
            </button>
        </PopoverTrigger>
        <PopoverContent v-bind="panelName" :class="contentClasses" align="start">
            <Command disable-filter :model-value="emptySelection" :multiple="multiple" :disabled="disabled">
                <CommandInput
                    v-model="searchQuery"
                    :aria-label="t('combobox.searchLabel')"
                    :placeholder="resolvedSearchPlaceholder"
                    class="py-0"
                >
                    <template v-if="loading" #icon>
                        <Spinner size="sm" class="shrink-0" />
                    </template>
                </CommandInput>
                <CommandEmpty v-if="!showCreateItem && !loading" class="overflow-y-auto px-2 py-[clamp(--spacing(1),calc(var(--brutx-search-half)_-_--spacing(8)),--spacing(8))]">
                    {{ resolvedEmptyText }}
                </CommandEmpty>
                <CommandList
                    :id="contentId"
                    :aria-busy="loading || undefined"
                    class="py-(--brutx-search-gap) scroll-py-[min(--spacing(1),var(--brutx-search-gap))]"
                    v-bind="panelName"
                >
                    <CommandItem
                        v-if="showCreateItem"
                        :value="searchQuery"
                        @select="handleCreate"
                    >
                        <span class="min-w-0 flex-1 whitespace-normal wrap-anywhere">{{ createItemLabel }}</span>
                    </CommandItem>
                    <CommandGroup class="py-[min(--spacing(1),var(--brutx-search-gap))]">
                        <CommandItem
                            v-for="option in filteredOptions"
                            :key="option.value"
                            :value="option.value"
                            :disabled="option.disabled"
                            @select="handleSelect"
                        >
                            <template v-if="multiple">
                                <div
                                    :class="isSelected(option.value) ? checkboxSelectedClasses : checkboxUnselectedClasses"
                                >
                                    <Check v-if="isSelected(option.value)" :class="checkIconClasses" />
                                </div>
                            </template>
                            <Check
                                v-else
                                :class="isSelected(option.value) ? checkSelectedClasses : checkUnselectedClasses"
                            />
                            <span class="min-w-0 flex-1 whitespace-normal wrap-anywhere">{{ option.label }}</span>
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </Command>
        </PopoverContent>
    </PopoverRoot>
</template>
