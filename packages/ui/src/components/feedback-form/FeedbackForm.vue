<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, reactive, useId, watch } from 'vue'
import { Send } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import Card from '../card/Card.vue'
import CardContent from '../card/CardContent.vue'
import Input from '../input/Input.vue'
import Textarea from '../textarea/Textarea.vue'
import Button from '../button/Button.vue'
import Result from '../result/Result.vue'
import Label from '../label/Label.vue'

interface FeedbackFormProps {
    title?: string
    description?: string
    submitText?: string
    loading?: boolean
    success?: boolean
    successTitle?: string
    successDescription?: string
    successConfirmText?: string
    class?: string
    iconSize?: IconSize
}

const props = withDefaults(defineProps<FeedbackFormProps>(), {
    title: undefined,
    description: undefined,
    submitText: undefined,
    loading: false,
    success: false,
    successTitle: undefined,
    successDescription: undefined,
    successConfirmText: undefined,
    class: undefined,
    iconSize: 'md',
})

const emit = defineEmits<{
    submit: [payload: { name: string; email: string; subject: string; message: string }]
    'success-confirm': []
}>()

const { t } = useLocale()

const uid = useId()
const fieldId = (suffix: string) => `feedback-${uid}-${suffix}`

const resolvedTitle = computed(() => props.title ?? t('feedbackForm.defaultTitle'))
const resolvedDescription = computed(() => props.description ?? t('feedbackForm.defaultDescription'))
const resolvedSubmitText = computed(() => props.submitText ?? t('feedbackForm.defaultSubmitText'))
const resolvedSuccessTitle = computed(() => props.successTitle ?? t('feedbackForm.successTitle'))
const resolvedSuccessDescription = computed(() => props.successDescription ?? t('feedbackForm.successDescription'))
const resolvedSuccessConfirmText = computed(() => props.successConfirmText ?? t('feedbackForm.successConfirmText'))
const nameLabel = computed(() => t('feedbackForm.nameLabel'))
const emailLabel = computed(() => t('feedbackForm.emailLabel'))
const subjectLabel = computed(() => t('feedbackForm.subjectLabel'))
const messageLabel = computed(() => t('feedbackForm.messageLabel'))

const name = ref('')
const email = ref('')
const subject = ref('')
const message = ref('')
const rootElement = ref<HTMLElement | null>(null)
const nameInput = ref<InstanceType<typeof Input> | null>(null)
const emailInput = ref<InstanceType<typeof Input> | null>(null)
const messageInput = ref<InstanceType<typeof Textarea> | null>(null)
const submitButton = ref<InstanceType<typeof Button> | null>(null)
const successConfirm = ref<InstanceType<typeof Button> | null>(null)

const rootClasses = computed(() => cn('w-full max-w-2xl mx-auto', props.class))
const errorClasses = computed(() => cn('text-sm font-medium', brutalDestructiveTextClasses))

const iconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'mr-2')
)

const errors = reactive({
    name: '',
    email: '',
    message: '',
})

const submitting = ref(false)
const isSubmitting = computed(() => props.loading || submitting.value)
let submitFocus: AbortController | undefined

// 输入修正时即时清除对应错误，避免旧错误滞留误导
watch(name, () => {
    errors.name = ''
})
watch(email, () => {
    errors.email = ''
})
watch(message, () => {
    errors.message = ''
})

// 父组件 loading 结束或进入成功态时复位防重锁，允许下一次提交
watch(
    () => [props.loading, props.success],
    ([loading, success]) => {
        if (!loading || success) submitting.value = false
    },
)

function releaseSubmitFocus() {
    submitFocus?.abort()
    submitFocus = undefined
}

function trackSubmitFocus() {
    releaseSubmitFocus()
    const root = rootElement.value
    if (!root) return
    const document = root.ownerDocument
    const submitOrigin = document.activeElement
    if (!root.contains(submitOrigin)) return

    // 禁用控件时，浏览器会暂时把焦点移到 body。用户的下一次主动交互决定焦点归属。
    submitFocus = new AbortController()
    const options = { capture: true, signal: submitFocus.signal }
    document.addEventListener('focusin', (event) => {
        if (event.target !== submitOrigin && event.target !== document.body) releaseSubmitFocus()
    }, options)
    document.addEventListener('pointerdown', releaseSubmitFocus, options)
}

onBeforeUnmount(releaseSubmitFocus)

watch(() => props.loading, async (loading) => {
    const focusOwner = submitFocus
    if (loading || props.success || !focusOwner) return

    await nextTick()
    if (props.loading || props.success || submitFocus !== focusOwner) return

    releaseSubmitFocus()
    const document = rootElement.value?.ownerDocument
    if (document && document.activeElement === document.body) submitButton.value?.$el.focus()
})

watch(() => props.success, async (success) => {
    const root = rootElement.value
    if (!root) return

    const document = root.ownerDocument
    const shouldMoveFocus = root.contains(document.activeElement)
        || (success && submitFocus && document.activeElement === document.body)
    releaseSubmitFocus()
    if (!shouldMoveFocus) return

    await nextTick()
    if (success !== props.success || (document.activeElement !== document.body && !root.contains(document.activeElement))) return

    if (success) successConfirm.value?.$el.focus()
    else if (nameInput.value?.ref && !nameInput.value.ref.disabled) nameInput.value.focus()
    else root.focus()
})

function isValidEmail(value: string) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return false
    const input = emailInput.value?.ref
    if (!input) return true
    if (input.value === value) return !input.validity.typeMismatch
    // 使用提交值进行原生格式校验，保留编辑框里的粘贴内容和选区。
    const validator = input.cloneNode() as HTMLInputElement
    validator.value = value
    return !validator.validity.typeMismatch
}

function validate(): boolean {
    errors.name = ''
    errors.email = ''
    errors.message = ''

    const trimmedName = name.value.trim()
    const trimmedEmail = email.value.trim()
    const trimmedMessage = message.value.trim()

    if (!trimmedName) {
        errors.name = t('feedbackForm.nameRequired')
    }
    if (!trimmedEmail) {
        errors.email = t('feedbackForm.emailRequired')
    } else if (!isValidEmail(trimmedEmail)) {
        errors.email = t('feedbackForm.emailInvalid')
    }
    if (!trimmedMessage) {
        errors.message = t('feedbackForm.messageRequired')
    }

    return !errors.name && !errors.email && !errors.message
}

async function handleSubmit() {
    if (props.loading || submitting.value) return
    if (!validate()) {
        await nextTick()
        const firstInvalidInput = errors.name ? nameInput.value : errors.email ? emailInput.value : messageInput.value
        firstInvalidInput?.focus()
        return
    }

    trackSubmitFocus()
    submitting.value = true
    emit('submit', {
        name: name.value.trim(),
        email: email.value.trim(),
        subject: subject.value.trim(),
        message: message.value.trim(),
    })

    // 父组件未在提交回调中同步接管 loading 时，防重锁只覆盖当前提交回合
    void nextTick(() => {
        if (!props.loading) submitting.value = false
    })
}

function handleSuccessConfirm() {
    name.value = ''
    email.value = ''
    subject.value = ''
    message.value = ''
    errors.name = ''
    errors.email = ''
    errors.message = ''
    emit('success-confirm')
}
</script>

<template>
    <div ref="rootElement" :class="rootClasses" tabindex="-1">
        <Result
            v-if="success"
            status="success"
            :title="resolvedSuccessTitle"
            :sub-title="resolvedSuccessDescription"
            :icon-size="iconSize"
        >
            <template #extra>
                <Button ref="successConfirm" variant="primary" @click="handleSuccessConfirm">
                    {{ resolvedSuccessConfirmText }}
                </Button>
            </template>
        </Result>

        <template v-else>
            <slot name="header">
                <div class="text-center mb-8">
                    <h2 class="text-3xl font-black tracking-tight">
                        {{ resolvedTitle }}
                    </h2>
                    <p v-if="resolvedDescription" class="mt-2 text-brutal-muted-foreground font-medium">
                        {{ resolvedDescription }}
                    </p>
                </div>
            </slot>

            <slot>
                <Card variant="default">
                    <CardContent class="pt-6">
                        <form class="space-y-4" novalidate @submit.prevent="handleSubmit">
                            <div class="space-y-2">
                                <Label :for="fieldId('name')" required>
                                    {{ nameLabel }}
                                </Label>
                                <Input
                                    :id="fieldId('name')"
                                    ref="nameInput"
                                    v-model="name"
                                    :placeholder="nameLabel"
                                    :variant="errors.name ? 'error' : 'default'"
                                    :disabled="isSubmitting"
                                    :aria-invalid="!!errors.name"
                                    :aria-errormessage="errors.name ? fieldId('name-error') : undefined"
                                    :aria-required="true"
                                />
                                <p v-if="errors.name" :id="fieldId('name-error')" :class="errorClasses">
                                    {{ errors.name }}
                                </p>
                            </div>
                            <div class="space-y-2">
                                <Label :for="fieldId('email')" required>
                                    {{ emailLabel }}
                                </Label>
                                <Input
                                    :id="fieldId('email')"
                                    ref="emailInput"
                                    v-model="email"
                                    type="email"
                                    :placeholder="emailLabel"
                                    :variant="errors.email ? 'error' : 'default'"
                                    :disabled="isSubmitting"
                                    :aria-invalid="!!errors.email"
                                    :aria-errormessage="errors.email ? fieldId('email-error') : undefined"
                                    :aria-required="true"
                                />
                                <p v-if="errors.email" :id="fieldId('email-error')" :class="errorClasses">
                                    {{ errors.email }}
                                </p>
                            </div>
                            <div class="space-y-2">
                                <Label :for="fieldId('subject')">
                                    {{ subjectLabel }}
                                </Label>
                                <Input :id="fieldId('subject')" v-model="subject" :placeholder="subjectLabel" :disabled="isSubmitting" />
                            </div>
                            <div class="space-y-2">
                                <Label :for="fieldId('message')" required>
                                    {{ messageLabel }}
                                </Label>
                                <Textarea
                                    :id="fieldId('message')"
                                    ref="messageInput"
                                    v-model="message"
                                    :placeholder="messageLabel"
                                    :variant="errors.message ? 'error' : 'default'"
                                    :disabled="isSubmitting"
                                    :aria-invalid="!!errors.message"
                                    :aria-errormessage="errors.message ? fieldId('message-error') : undefined"
                                    :aria-required="true"
                                />
                                <p v-if="errors.message" :id="fieldId('message-error')" :class="errorClasses">
                                    {{ errors.message }}
                                </p>
                            </div>
                            <Button ref="submitButton" variant="primary" type="submit" class="w-full" :loading="isSubmitting">
                                <Send :class="iconClasses" aria-hidden="true" />
                                {{ resolvedSubmitText }}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </slot>

            <slot name="footer" />
        </template>
    </div>
</template>
