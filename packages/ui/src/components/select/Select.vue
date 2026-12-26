<script setup lang="ts">
import { computed, createCommentVNode, getCurrentInstance, nextTick, onBeforeUnmount, shallowRef, useId, useSlots, useTemplateRef, watch } from 'vue'
import { injectSelectRootContext, SelectRoot, SelectGroup, SelectValue } from 'reka-ui'
import SelectTrigger from './SelectTrigger.vue'
import SelectContent from './SelectContent.vue'
import SelectItem from './SelectItem.vue'
import SelectLabel from './SelectLabel.vue'
import { cn } from '@/lib/utils'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { usePrimitiveDirection } from '@/lib/primitive-direction'
import { useNativeFormReset } from '@/lib/native-form-reset'
import { focusNativeFormControl, positionNativeFormProxy } from '@/lib/native-form-focus'
import { useSelectionOpen } from '@/composables/useSelectionOpen'
import { useLocale } from '@/composables/useLocale'
import type { SelectProps, SelectOption } from './types'

const {
    dir = undefined,
    options = [],
    groupField = undefined,
    groupLabel = undefined,
    placeholder = undefined,
    emptyText = undefined,
    open: parentOpen = undefined,
    defaultOpen = false,
    disabled = false,
    required = false,
    name = undefined,
    id = undefined,
    ariaLabelledby = undefined,
    ariaLabel = undefined,
    size = 'default',
    variant = 'default',
    errorMessage = undefined,
    clearable = false,
    position = 'popper',
    class: className = undefined,
    triggerClass = undefined,
    contentClass = undefined,
    itemVariant = 'default',
    modelValue: parentValue = undefined,
} = defineProps<SelectProps>()

const { t } = useLocale()
const emptyId = `select-empty-${useId()}`
const computedPlaceholder = computed(() => placeholder ?? t('select.placeholder'))

defineOptions({ inheritAttrs: false })

const emit = defineEmits<{
    'update:modelValue': [value: string | undefined]
    'update:open': [value: boolean]
}>()

const { open } = useSelectionOpen({
    openProp: () => parentOpen,
    defaultOpen,
    disabled: () => disabled,
    emitUpdateOpen: value => emit('update:open', value),
})

const instance = getCurrentInstance()
function readControlledValue() {
    const value = parentValue
    const bindings = instance?.vnode.props
    // 显式空值的 v-model 仍由父组件控制，只有监听器的用法仍使用本地状态。
    const bound = bindings && ('modelValue' in bindings || 'model-value' in bindings)
        && ('onUpdate:modelValue' in bindings || 'onUpdate:model-value' in bindings)
    return bound ? value ?? null : undefined
}

const selectContext = shallowRef<ReturnType<typeof injectSelectRootContext>>()
function NativeFieldStart() {
    selectContext.value = injectSelectRootContext()
    return createCommentVNode()
}
const NativeFieldBoundary = () => createCommentVNode()
const nativeFieldStart = useTemplateRef<Comment>('nativeFieldStart')
const nativeFieldEnd = useTemplateRef<Comment>('nativeFieldEnd')

const direction = usePrimitiveDirection(() => dir, () => nativeFieldStart.value?.parentElement)

function findNativeSelect(): HTMLSelectElement | undefined {
    const start = nativeFieldStart.value
    const end = nativeFieldEnd.value
    if (!start || !end || start.parentNode !== end.parentNode) return undefined
    // Reka 在默认插槽后渲染原生代理。插槽末尾与实例末尾限定了代理的查找范围。
    for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) {
        if (node instanceof HTMLSelectElement) return node
    }
    return undefined
}

const nativeValidationMessage = shallowRef('')

function clearNativeValidation() {
    nativeValidationMessage.value = ''
}

const { value: currentValue, updateValue, bindResetRoot, flushFormReset } = useNativeFormReset(
    readControlledValue,
    parentValue ?? null,
    () => {
        clearNativeValidation()
        void nextTick(() => {
            const select = findNativeSelect()
            if (!select) return
            if (currentValue.value === '') select.selectedIndex = -1
            else select.value = currentValue.value ?? ''
        })
    },
    findNativeSelect,
)
const selectedValue = computed(() => currentValue.value ?? undefined)

watch(() => parentValue, value => updateValue(value ?? null), { flush: 'sync' })
watch([currentValue, () => required, () => disabled, () => name], clearNativeValidation)

// 选项注册会重建原生代理。DOM 完成更新后再判断当前值是否通过校验。
watch(() => nativeValidationMessage.value ? selectContext.value?.optionsSet.value : undefined, () => {
    if (nativeValidationMessage.value && findNativeSelect()?.validity.valid) clearNativeValidation()
}, { deep: true, flush: 'post' })

function onNativeSelectEvent(event: Event) {
    const { target } = event
    if (!(target instanceof HTMLSelectElement) || target !== findNativeSelect()) return
    // 原生代理可能随选项重建。每次校验时，先让浏览器能按当前字段位置滚动。
    if (event.type === 'invalid') return positionNativeFormProxy(target)
    nativeValidationMessage.value = target.validationMessage
    focusNativeFormControl(target, selectContext.value?.triggerElement.value)
}

let nativeFieldRoot: Node | undefined
function unbindNativeFieldRoot() {
    nativeFieldRoot?.removeEventListener('invalid', onNativeSelectEvent, true)
    nativeFieldRoot?.removeEventListener('focus', onNativeSelectEvent, true)
}

function bindNativeFieldRoot() {
    const nextRoot = nativeFieldStart.value?.getRootNode()
    if (nativeFieldRoot === nextRoot) return
    unbindNativeFieldRoot()
    nativeFieldRoot = nextRoot
    nativeFieldRoot?.addEventListener('invalid', onNativeSelectEvent, true)
    nativeFieldRoot?.addEventListener('focus', onNativeSelectEvent, true)
    bindResetRoot(nativeFieldStart.value)
}

onBeforeUnmount(unbindNativeFieldRoot)

function setModelValue(value: string | null) {
    flushFormReset()
    if (value === currentValue.value) return
    updateValue(value)
    emit('update:modelValue', value ?? undefined)
}

const slots = useSlots()
const hasDefaultSlot = computed(() => !!slots.default)
const hasTriggerSlot = computed(() => !!slots.trigger)

interface GroupedItems {
    key: string | symbol
    label: string
    options: SelectOption[]
}

const ungroupedKey = Symbol('select-ungrouped')

// 组件级归一化：父组件可能显式传 null（如 data?.list），解构默认值仅在 undefined 时生效，
// 这里统一归一化为空数组，供分组/非分组两条渲染路径共用，避免各路径各自防御造成不一致
const normalizedOptions = computed<SelectOption[]>(() => options ?? [])

const grouped = computed<GroupedItems[]>(() => {
    const list = normalizedOptions.value

    if (!groupField) {
        return []
    }
    const groups: Record<string, SelectOption[]> = Object.create(null)
    const noGroup: SelectOption[] = []

    list.forEach((opt) => {
        const val = opt[groupField]
        if (val !== undefined && val !== null) {
            const key = String(val)
            if (!groups[key]) {
                groups[key] = []
            }
            groups[key].push(opt)
        } else {
            noGroup.push(opt)
        }
    })

    const result: GroupedItems[] = Object.entries(groups).map(([key, groupOptions]) => {
        const firstOpt = groupOptions[0]
        const label =
            groupLabel && firstOpt && firstOpt[groupLabel] !== undefined
                ? String(firstOpt[groupLabel])
                : key
        return {
            key,
            label,
            options: groupOptions,
        }
    })

    if (noGroup.length > 0) {
        result.push({
            key: ungroupedKey,
            label: '',
            options: noGroup,
        })
    }

    return result
})

const triggerClasses = computed(() => cn(className, triggerClass))
const nativeValidationClasses = computed(() => cn('mt-1 text-sm', brutalDestructiveTextClasses))
</script>

<template>
    <SelectRoot
        v-bind="$attrs"
        v-model:open="open"
        :dir="direction"
        :model-value="currentValue"
        :name="name"
        :disabled="disabled"
        :required="required"
        @update:model-value="setModelValue"
    >
        <!-- 完全自定义模式：使用默认插槽接管全部内容 -->
        <slot v-if="hasDefaultSlot" />
        <template v-else>
            <!-- 触发器：优先使用具名 trigger 插槽，否则使用内置触发器 -->
            <slot v-if="hasTriggerSlot" name="trigger" />
            <SelectTrigger
                v-else
                :id="id"
                :title="computedPlaceholder"
                :aria-labelledby="ariaLabelledby?.trim() || undefined"
                :aria-label="ariaLabelledby?.trim() ? undefined : ariaLabel?.trim() || undefined"
                :size="size"
                :variant="nativeValidationMessage ? 'error' : variant"
                :error-message="errorMessage || nativeValidationMessage"
                :disabled="disabled"
                :clearable="required ? false : clearable"
                :model-value="selectedValue"
                :class="triggerClasses"
                @clear="setModelValue(null)"
            >
                <SelectValue :placeholder="computedPlaceholder" />
            </SelectTrigger>

            <!-- 内容区：始终由 props 数据驱动渲染 -->
            <SelectContent
                :position="position"
                :class="contentClass"
                :aria-describedby="normalizedOptions.length ? undefined : emptyId"
            >
                <p
                    v-if="!normalizedOptions.length"
                    :id="emptyId"
                    aria-hidden="true"
                    class="px-2 py-3 text-center text-sm font-bold text-brutal-muted-foreground wrap-anywhere"
                >
                    {{ emptyText ?? t('select.emptyText') }}
                </p>
                <template v-else-if="groupField">
                    <SelectGroup
                        v-for="group in grouped"
                        :key="group.key"
                    >
                        <SelectLabel v-if="group.label">{{ group.label }}</SelectLabel>
                        <SelectItem
                            v-for="opt in group.options"
                            :key="opt.value"
                            :value="opt.value"
                            :disabled="opt.disabled"
                            :variant="itemVariant"
                        >
                            {{ opt.label }}
                        </SelectItem>
                    </SelectGroup>
                </template>
                <template v-else>
                    <SelectItem
                        v-for="opt in normalizedOptions"
                        :key="opt.value"
                        :value="opt.value"
                        :disabled="opt.disabled"
                        :variant="itemVariant"
                    >
                        {{ opt.label }}
                    </SelectItem>
                </template>
            </SelectContent>
        </template>
        <NativeFieldStart ref="nativeFieldStart" />
    </SelectRoot>
    <NativeFieldBoundary ref="nativeFieldEnd" @vue:mounted="bindNativeFieldRoot" @vue:updated="bindNativeFieldRoot" />
    <p v-if="nativeValidationMessage && (hasDefaultSlot || hasTriggerSlot)" :class="nativeValidationClasses" role="alert">
        {{ nativeValidationMessage }}
    </p>
</template>
