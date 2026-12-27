<script setup lang="ts">
import {
    TagsInputInput as TagsInputInputPrimitive,
    type TagsInputInputProps,
    useForwardProps,
} from 'reka-ui'
import { computed } from 'vue'
import { cn } from '@/lib/utils'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { injectTagsInputLabel } from './tags-input-context'

interface Props extends TagsInputInputProps, /* @vue-ignore */ ElementLabelAttributes {
    class?: string
}

const props = defineProps<Props>()

const delegatedProps = computed(() => {
    const { class: _, ...delegated } = props
    return delegated
})

const forwarded = useForwardProps(delegatedProps)
const groupLabel = injectTagsInputLabel(null)

function editorAttrs(attrs: Record<string, unknown>) {
    return {
        title: attrs['aria-label'] || attrs['aria-labelledby'] ? undefined : groupLabel?.value,
        'data-tags-input-control': '',
    } satisfies NativeElementAttributes
}

const classes = computed(() =>
    cn(
        'min-h-6 min-w-0 max-w-full flex-auto bg-transparent px-2 text-sm font-bold placeholder:text-brutal-placeholder placeholder:font-normal focus:outline-none disabled:cursor-not-allowed',
        props.class
    )
)
</script>

<template>
    <TagsInputInputPrimitive
        v-bind="{ ...forwarded, ...editorAttrs($attrs) }"
        :class="classes"
    />
</template>
