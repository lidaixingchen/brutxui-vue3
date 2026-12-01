<script setup lang="ts">
import { inject, ref, computed, onBeforeUnmount } from 'vue'
import { Primitive } from 'reka-ui'
import { cn } from '@/lib/utils'
import { formContextKey, formControlTargetKey, formFieldKey, formItemKey } from './form-context'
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

// 组装 aria-describedby，过滤空 id；error 判空与 FormMessage 的 trim 一致，
// 避免纯空白错误时引用不存在的 messageId 造成悬空引用
const describedBy = computed(() => {
    const ids = fieldContext.error.value?.trim()
        ? [itemContext.formDescriptionId, itemContext.formMessageId]
        : [itemContext.formDescriptionId]
    return ids.filter(Boolean).join(' ') || undefined
})
</script>

<template>
    <!-- 注意：as-child 模式下默认插槽必须有且仅有一个根节点，否则属性合并失效 -->
    <Primitive
        :id="itemContext.formItemId || undefined"
        as-child
        :class="rootClasses"
        :aria-describedby="describedBy"
        :aria-invalid="!!fieldContext.error.value || undefined"
        :data-form-size="formSize"
        :data-form-field="fieldContext.name.value || undefined"
    >
        <slot
            :id="itemContext.formItemId || undefined"
            :class="rootClasses"
            v-bind="{
                ariaDescribedby: describedBy,
                ariaInvalid: !!fieldContext.error.value || undefined,
                size: formSize,
            }"
        />
    </Primitive>
</template>
