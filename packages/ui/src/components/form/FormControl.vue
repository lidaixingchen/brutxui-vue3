<script setup lang="ts">
import { inject, ref, computed, onBeforeUnmount } from 'vue'
import { Primitive } from 'reka-ui'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { formContextKey, formControlTargetKey, formFeedbackKey, formFieldKey, formItemKey } from './form-context'
import { formControlVariants, type FormLayoutPosition, type FormLayoutSize } from './form-variants'

interface FormControlProps {
    class?: string
}

const props = defineProps<FormControlProps>()

const defaultFieldContext = {
    name: ref(''),
    error: ref<string | undefined>(undefined),
    value: ref<unknown>(undefined),
    setValue: () => {},
    setError: () => {},
}
const defaultItemContext = { formItemId: '', formDescriptionId: '', formMessageId: '' }

const fieldContext = inject(formFieldKey, defaultFieldContext)
const itemContext = inject(formItemKey, defaultItemContext)
const form = inject(formContextKey, null)
const feedback = inject(formFeedbackKey, null)
const registerTarget = inject(formControlTargetKey, null)

const layout = computed(() => form?.value)
const labelPosition = computed<FormLayoutPosition>(() => layout.value?.labelPosition ?? 'top')
const formSize = computed<FormLayoutSize | undefined>(() => layout.value?.size)
const rootClasses = computed(() =>
    cn(formControlVariants({ labelPosition: labelPosition.value }), props.class)
)

if (fieldContext === defaultFieldContext || itemContext === defaultItemContext) {
    console.warn('[BrutxUI FormControl] Must be used inside FormItem/FormField components.')
} else if (registerTarget) {
    onBeforeUnmount(registerTarget({ path: fieldContext.name, id: itemContext.formItemId }))
}

// 提示段落按需渲染。独立提供 FormItemContext 的控件沿用上下文中的关联 ID。
const describedBy = computed(() => {
    const description = feedback ? feedback.description.value?.id : itemContext.formDescriptionId
    const message = feedback ? feedback.message.value?.id : itemContext.formMessageId
    return [description, fieldContext.error.value?.trim() && message].filter(Boolean).join(' ') || undefined
})

const controlAttrs = computed(() => ({
    id: itemContext.formItemId || undefined,
    'aria-describedby': describedBy.value,
    'aria-invalid': !!fieldContext.error.value || undefined,
    'data-form-size': formSize.value,
    'data-form-field': fieldContext.name.value || undefined,
} satisfies NativeElementAttributes))
</script>

<template>
    <!-- 注意：as-child 模式下默认插槽必须有且仅有一个根节点，否则属性合并失效 -->
    <Primitive as-child v-bind="controlAttrs" :class="rootClasses">
        <slot
            :id="controlAttrs.id"
            :class="rootClasses"
            v-bind="{
                ariaDescribedby: controlAttrs['aria-describedby'],
                ariaInvalid: controlAttrs['aria-invalid'],
                size: formSize,
            }"
        />
    </Primitive>
</template>
