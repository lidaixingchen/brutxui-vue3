<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { cn } from '@/lib/utils'
import { formContextKey, formFeedbackKey, formFieldKey, formItemKey } from './form-context'
import {
    formMessageVariants,
    type FormLayoutPosition,
    type FormLayoutSize,
} from './form-variants'

interface FormMessageProps {
    class?: string
}

const props = defineProps<FormMessageProps>()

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
const layout = computed(() => form?.value)
const labelPosition = computed<FormLayoutPosition>(() => layout.value?.labelPosition ?? 'top')
const size = computed<FormLayoutSize>(() => layout.value?.size ?? 'default')

if (fieldContext === defaultFieldContext || itemContext === defaultItemContext) {
    console.warn('[BrutxUI FormMessage] Must be used inside FormItem/FormField components.')
}

// 判空基于 trim 后的结果（纯空白不渲染，避免空 role=alert 播报），
// 展示仍用原始 errorMessage，不改变错误提示内容
const body = computed(() => fieldContext.error.value?.trim() ? fieldContext.error.value : '')

const classes = computed(() =>
    cn(
        formMessageVariants({ labelPosition: labelPosition.value, size: size.value }),
        props.class,
    )
)
</script>

<template>
    <p v-if="body" :id="itemContext.formMessageId || undefined" :ref="feedback?.message" role="alert" :class="classes">
        {{ body }}
    </p>
</template>
