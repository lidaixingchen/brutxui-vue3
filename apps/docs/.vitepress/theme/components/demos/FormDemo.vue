<script setup lang="ts">
import { ref } from 'vue'
import {
    Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription,
} from 'brutx-ui-vue/form'
import { Input, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const emailInput = ref<InstanceType<typeof Input> | null>(null)
const submitted = ref(false)
const initialValues = { username: '', email: '' }
const minLength = 2
const maxLength = 50

function textField<T extends { modelValue: unknown }>(field: T) {
    return { ...field, modelValue: String(field.modelValue ?? '') }
}

const schema = {
    username(value: string) {
        const length = value.trim().length
        if (length < minLength) return text('用户名太短', 'Username is too short')
        if (length > maxLength) return text('用户名太长', 'Username is too long')
        return true
    },
    email(value: string) {
        return (!!value.trim() && !emailInput.value?.ref?.validity.typeMismatch)
            || text('请输入有效的邮箱地址', 'Enter a valid email address')
    },
}
</script>

<template>
    <Form
        class="w-full max-w-sm space-y-4"
        label-position="top"
        autocomplete="off"
        novalidate
        scroll-to-error
        :initial-values="initialValues"
        :validation-schema="schema"
        @submit="submitted = true"
        @input="submitted = false"
        @reset="submitted = false"
    >
        <FormField v-slot="{ componentField }" name="username">
            <FormItem>
                <FormLabel>{{ text('用户名', 'Username') }}</FormLabel>
                <FormControl>
                    <Input v-bind="textField(componentField)" required placeholder="Brutx" />
                </FormControl>
                <FormDescription>
                    {{ text(`${minLength} 至 ${maxLength} 个字符`, `${minLength} to ${maxLength} characters`) }}
                </FormDescription>
                <FormMessage />
            </FormItem>
        </FormField>
        <FormField v-slot="{ componentField }" name="email">
            <FormItem>
                <FormLabel>{{ text('邮箱', 'Email') }}</FormLabel>
                <FormControl>
                    <Input ref="emailInput" v-bind="textField(componentField)" type="email" required placeholder="a@demo.test" />
                </FormControl>
                <FormDescription>{{ text('仅在本页校验，请使用示例邮箱。', 'Use a sample email. This preview runs locally.') }}</FormDescription>
                <FormMessage />
            </FormItem>
        </FormField>
        <div class="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" class="grow">{{ text('提交', 'Submit') }}</Button>
            <Button type="reset" variant="outline" class="grow">{{ text('重置', 'Reset') }}</Button>
        </div>
        <p role="status" aria-atomic="true" class="text-sm font-bold">
            {{ submitted ? text('校验通过，数据未发送。', 'Validation passed. No data was sent.') : '' }}
        </p>
    </Form>
</template>
