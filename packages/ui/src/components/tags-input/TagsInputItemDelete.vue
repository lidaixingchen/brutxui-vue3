<script setup lang="ts">
import {
    TagsInputItemDelete as TagsInputItemDeletePrimitive,
    type TagsInputItemDeleteProps,
    injectTagsInputItemContext,
    useForwardProps,
} from 'reka-ui'
import { computed, useId, type ButtonHTMLAttributes } from 'vue'
import { X } from '@lucide/vue'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { cn } from '@/lib/utils'
import { brutalPress, brutalVerticalPressTarget } from '@/lib/brutal-interaction-variants'
import { useLocale } from '@/composables/useLocale'

interface Props extends TagsInputItemDeleteProps, /* @vue-ignore */ ElementLabelAttributes {
    class?: string
    ariaLabel?: string
    type?: 'button' | 'submit' | 'reset'
}

const props = withDefaults(
    defineProps<Props>(),
    {
        class: undefined,
        ariaLabel: undefined,
        type: 'button',
    }
)

const { t } = useLocale()
const item = injectTagsInputItemContext(null)
const actionId = useId()
const resolvedAriaLabel = computed(() => {
    if (props.ariaLabel) return props.ariaLabel
    const action = t('tagsInput.delete')
    return item && !item.textId ? `${action} ${item.displayValue.value}` : action
})
const disabled = computed(() => item?.disabled?.value || undefined)

const delegatedProps = computed(() => {
    const { class: _, ariaLabel: _ariaLabel, type: _type, ...delegated } = props
    return delegated
})

const forwarded = useForwardProps(delegatedProps)

function deleteAttrs(id: unknown) {
    return {
        id: actionId,
        'aria-label': resolvedAriaLabel.value,
        'aria-labelledby': !props.ariaLabel && item?.textId ? `${id ?? actionId} ${item.textId}` : undefined,
        'aria-disabled': disabled.value,
        disabled: disabled.value,
        type: props.type,
    } satisfies ButtonHTMLAttributes
}

const classes = computed(() =>
    cn(
        'size-6 shrink-0 flex items-center justify-center border-3 border-brutal bg-brutal-bg text-brutal-fg shadow-brutal-sm transition-all motion-reduce:transition-none hover:bg-brutal-destructive hover:text-brutal-destructive-foreground hover:-translate-y-0.5 rounded-brutal cursor-pointer',
        'data-[disabled]:pointer-events-none data-[disabled]:bg-brutal-muted data-[disabled]:text-brutal-muted-foreground data-[disabled]:shadow-none',
        brutalPress,
        brutalVerticalPressTarget,
        props.class
    )
)
</script>

<template>
    <TagsInputItemDeletePrimitive
        v-bind="{ ...forwarded, ...deleteAttrs($attrs.id) }"
        :class="classes"
    >
        <slot>
            <X class="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
        </slot>
    </TagsInputItemDeletePrimitive>
</template>
