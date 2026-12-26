<script setup lang="ts">
import { TagsInputRoot, type TagsInputRootProps, type TagsInputRootEmits, useForwardPropsEmits } from 'reka-ui'
import { computed } from 'vue'
import { cn } from '@/lib/utils'
import { focusNativeFormControl, isRekaProxyFocus } from '@/lib/native-form-focus'
import { useLocale } from '@/composables/useLocale'
import { useTagRemoval } from './tags-input-removal'
import { provideTagsInputLabel } from './tags-input-context'

const props = defineProps<TagsInputRootProps & { class?: string; ariaLabel?: string }>()
const emit = defineEmits<TagsInputRootEmits>()

const { t } = useLocale()

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('tagsInput.label'))
provideTagsInputLabel(resolvedAriaLabel)

const delegatedProps = computed(() => {
    const { class: _, ariaLabel: __, ...delegated } = props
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
function onProxyFocus(event: FocusEvent) {
    if (!isRekaProxyFocus(event)) return
    const root = event.currentTarget
    const input = root.querySelector<HTMLElement>('input[data-tags-input-control]:not(:disabled)')
        ?? root.querySelector<HTMLElement>('input:is(:not([type]),[type="text"],[type="search"]):not([data-hidden]):not(:disabled)')
    focusNativeFormControl(event.target, input ?? root)
}
</script>

<template>
    <TagsInputRoot
        v-bind="forwarded"
        role="group"
        :class="classes"
        :aria-label="resolvedAriaLabel"
        :aria-disabled="props.disabled || undefined"
        @focus.capture="onProxyFocus"
        @click.capture="trackClick"
    >
        <TagCollection><slot /></TagCollection>
    </TagsInputRoot>
</template>
