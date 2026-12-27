<script setup lang="ts">
import { TagsInputRoot, type TagsInputRootProps, type TagsInputRootEmits, useForwardExpose, useForwardPropsEmits } from 'reka-ui'
import { computed } from 'vue'
import { NativeFormFields, nativeFormId } from '@/lib/native-form-fields'
import { cn } from '@/lib/utils'
import type { FormControlAttributes } from '@/lib/field-attributes'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { focusNativeFormControl } from '@/lib/native-form-focus'
import { useLocale } from '@/composables/useLocale'
import { useTagRemoval } from './tags-input-removal'
import { provideTagsInputLabel } from './tags-input-context'

interface Props extends TagsInputRootProps, /* @vue-ignore */ FormControlAttributes {
    class?: string
    ariaLabel?: string
}

const props = defineProps<Props>()
const emit = defineEmits<TagsInputRootEmits>()

const { t } = useLocale()
const { forwardRef, currentElement } = useForwardExpose()

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('tagsInput.label'))
provideTagsInputLabel(resolvedAriaLabel)

const delegatedProps = computed(() => {
    const { class: _class, ariaLabel: _ariaLabel, name: _name, ...delegated } = props
    return delegated
})

const forwarded = useForwardPropsEmits(delegatedProps, emit)
const { TagCollection, trackClick } = useTagRemoval(() => props.asChild, value => emit('removeTag', value))

const classes = computed(() =>
    cn(
        'flex min-w-0 max-w-full flex-wrap gap-2 items-center p-2 min-h-11 border-3 border-brutal bg-brutal-bg rounded-brutal shadow-brutal data-[disabled]:cursor-not-allowed data-[disabled]:bg-brutal-muted focus-within:ring-2 focus-within:ring-brutal-ring focus-within:ring-offset-2 focus-within:ring-offset-brutal-bg focus-within:outline-hidden transition-all duration-150 motion-reduce:transition-none',
        props.class
    )
)

function editor() {
    const root = currentElement.value
    return root?.querySelector<HTMLInputElement>('input[data-tags-input-control]:enabled')
        ?? root?.querySelector<HTMLInputElement>('input:is(:not([type]),[type="text"],[type="search"]):not([data-hidden]):enabled')
}

function onProxyFocus(event: FocusEvent) {
    if (!(event.target instanceof HTMLInputElement)) return
    // asChild 允许提交字段与自定义根元素并列，编辑框始终从当前根内查找。
    focusNativeFormControl(event.target, editor() ?? currentElement.value)
}

function onFrameClick(event: MouseEvent) {
    if (event.target !== event.currentTarget || props.disabled || event.defaultPrevented) return
    editor()?.focus()
}

const groupAttrs = computed(() => ({
    role: 'group',
    'aria-label': resolvedAriaLabel.value,
    'aria-disabled': props.disabled || undefined,
    onClickCapture: trackClick,
    onClick: onFrameClick,
} satisfies NativeElementAttributes))
</script>

<template>
    <TagsInputRoot
        :ref="forwardRef"
        v-slot="{ modelValue: tags }"
        v-bind="{ ...forwarded, ...groupAttrs }"
        :class="classes"
    >
        <TagCollection><slot /></TagCollection>
        <NativeFormFields
            v-if="name"
            :name="name"
            :value="tags"
            :form="nativeFormId($attrs.form)"
            :required="required"
            :disabled="disabled"
            @focus="onProxyFocus"
        />
    </TagsInputRoot>
</template>
