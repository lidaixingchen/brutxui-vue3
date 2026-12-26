<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { Mail, Lock } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { EMAIL_REGEX, PASSWORD_MIN_LENGTH } from '@/lib/validation'
import Button from '../button/Button.vue'
import Card from '../card/Card.vue'
import CardHeader from '../card/CardHeader.vue'
import CardContent from '../card/CardContent.vue'
import CardTitle from '../card/CardTitle.vue'
import CardDescription from '../card/CardDescription.vue'
import CardFooter from '../card/CardFooter.vue'
import Input from '../input/Input.vue'
import LabelRoot from '../label/Label.vue'

interface AuthCardTexts {
    welcomeBack?: string
    signInToContinue?: string
    google?: string
    github?: string
    orEmailLogin?: string
    email?: string
    password?: string
    forgotPassword?: string
    signIn?: string
    noAccount?: string
    register?: string
}

interface AuthCardProps {
    title?: string
    description?: string
    texts?: AuthCardTexts
    class?: string
    iconSize?: IconSize
    /** 异步提交期间置 true：禁用提交/社交登录按钮并阻止重复触发 */
    submitting?: boolean
    /** 密码最小长度（与后端策略不一致时覆盖），默认见 PASSWORD_MIN_LENGTH */
    passwordMinLength?: number
}

const props = withDefaults(defineProps<AuthCardProps>(), {
    title: undefined,
    description: undefined,
    texts: () => ({}),
    class: undefined,
    iconSize: 'md',
    submitting: false,
    passwordMinLength: PASSWORD_MIN_LENGTH,
})

const { t } = useLocale()

// 安全约束：login-submit 载荷携带明文密码，调用方必须仅在 HTTPS 下提交，
// 且不得将该 payload 打印到日志、埋点或开发工具中。
const emit = defineEmits<{
    'login-submit': [payload: { email: string; password: string }]
    'forgot-password': []
    'google-click': []
    'github-click': []
    'register-click': []
}>()

const rootClasses = computed(() => cn('w-full max-w-md mx-auto', props.class))

const iconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'stroke-[3]')
)

const fieldIconClasses = computed(() =>
    cn('absolute left-3 top-1/2 -translate-y-1/2 text-brutal-muted-foreground', iconClasses.value)
)

const brandIconClasses = cn(iconSizeVariants({ size: 'md' }), 'mr-2')

const emailId = useId()
const passwordId = useId()
const emailErrorId = useId()
const passwordErrorId = useId()
const emailInput = ref<InstanceType<typeof Input> | null>(null)
const passwordInput = ref<InstanceType<typeof Input> | null>(null)

const email = ref('')
const password = ref('')
const emailError = ref('')
const passwordError = ref('')


const resolvedTitle = computed(() => props.title ?? props.texts.welcomeBack ?? t('authCard.welcomeBack'))
const resolvedDescription = computed(() => props.description ?? props.texts.signInToContinue ?? t('authCard.signInToContinue'))
const resolvedGoogle = computed(() => props.texts.google ?? t('authCard.google'))
const resolvedGithub = computed(() => props.texts.github ?? t('authCard.github'))
const resolvedOrEmailLogin = computed(() => props.texts.orEmailLogin ?? t('authCard.orEmailLogin'))
const resolvedEmail = computed(() => props.texts.email ?? t('authCard.email'))
const resolvedPassword = computed(() => props.texts.password ?? t('authCard.password'))
const resolvedForgotPassword = computed(() => props.texts.forgotPassword ?? t('authCard.forgotPassword'))
const resolvedSignIn = computed(() => props.texts.signIn ?? t('authCard.signIn'))
const resolvedNoAccount = computed(() => props.texts.noAccount ?? t('authCard.noAccount'))
const resolvedRegister = computed(() => props.texts.register ?? t('authCard.register'))

// 输入修正时即时清除对应错误，避免旧错误滞留误导
watch(email, () => {
    emailError.value = ''
})
watch(password, () => {
    passwordError.value = ''
})

async function handleSubmit() {
    if (props.submitting) return
    emailError.value = ''
    passwordError.value = ''
    if (emailInput.value?.ref?.validity.typeMismatch || !EMAIL_REGEX.test(email.value)) {
        emailError.value = t('authCard.invalidEmail')
    }
    if (!password.value) {
        passwordError.value = t('authCard.passwordRequired')
    // 按 Unicode 码点计数（[...str] 拆分代理对），避免 emoji 等补充平面字符按 UTF-16 码元多计
    } else if ([...password.value].length < props.passwordMinLength) {
        passwordError.value = t('authCard.passwordTooShort', { min: props.passwordMinLength })
    }
    if (emailError.value || passwordError.value) {
        await nextTick()
        const firstInvalidInput = emailError.value ? emailInput.value : passwordInput.value
        firstInvalidInput?.focus()
        return
    }
    emit('login-submit', { email: email.value, password: password.value })
}
</script>

<template>
    <Card :class="rootClasses" variant="default">
        <CardHeader>
            <CardTitle class="min-w-0 break-words text-2xl">
{{ resolvedTitle }}
</CardTitle>
            <CardDescription class="break-words">{{ resolvedDescription }}</CardDescription>
        </CardHeader>
        <CardContent>
            <div class="grid grid-cols-1 gap-3 mb-6 sm:grid-cols-2">
                <Button variant="outline" class="w-full min-w-0 whitespace-normal break-words" :disabled="submitting" @click="emit('google-click')">
                    <svg :class="brandIconClasses" viewBox="0 0 24 24" aria-hidden="true"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="var(--brutal-info, #4A90D9)" /><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="var(--brutal-success, #7FB069)" /><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="var(--brutal-accent, #FFE66D)" /><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="var(--brutal-destructive, #EF476F)" /></svg>
                    {{ resolvedGoogle }}
                </Button>
                <Button variant="outline" class="w-full min-w-0 whitespace-normal break-words" :disabled="submitting" @click="emit('github-click')">
                    <svg :class="brandIconClasses" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" /></svg>
                    {{ resolvedGithub }}
                </Button>
            </div>

            <div class="relative mb-6">
                <div class="absolute inset-0 flex items-center">
<div class="w-full border-t-3 border-brutal" />
</div>
                <div class="relative flex justify-center text-xs">
<span class="bg-brutal-bg px-2 font-bold text-brutal-muted-foreground">{{ resolvedOrEmailLogin }}</span>
</div>
            </div>

            <form class="space-y-4" novalidate @submit.prevent="handleSubmit">
                <div class="space-y-2">
                    <LabelRoot :for="emailId">
{{ resolvedEmail }}
</LabelRoot>
                    <div class="relative">
                        <Mail :class="fieldIconClasses" aria-hidden="true" />
                        <Input
                            :id="emailId"
                            ref="emailInput"
                            v-model="email"
                            type="email"
                            autocomplete="email"
                            :variant="emailError ? 'error' : 'default'"
                            :aria-describedby="emailError ? emailErrorId : undefined"
                            :placeholder="t('authCard.emailPlaceholder')"
                            size="default"
                            class="pl-10"
                        />
                    </div>
                    <p v-if="emailError" :id="emailErrorId" class="w-fit max-w-full break-words rounded-brutal bg-brutal-destructive px-2 py-1 text-sm font-bold text-brutal-destructive-foreground">
{{ emailError }}
</p>
                </div>
                <div class="space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <LabelRoot :for="passwordId">
{{ resolvedPassword }}
</LabelRoot>
                        <Button type="button" variant="link" class="min-w-0 whitespace-normal break-words text-right text-sm font-bold underline decoration-brutal-primary underline-offset-2" @click="emit('forgot-password')">
{{ resolvedForgotPassword }}
</Button>
                    </div>
                    <div class="relative">
                        <Lock :class="fieldIconClasses" aria-hidden="true" />
                        <Input
                            :id="passwordId"
                            ref="passwordInput"
                            v-model="password"
                            type="password"
                            show-password
                            autocomplete="current-password"
                            :variant="passwordError ? 'error' : 'default'"
                            :aria-describedby="passwordError ? passwordErrorId : undefined"
                            :placeholder="t('authCard.passwordPlaceholder')"
                            size="default"
                            class="pl-10"
                        />
                    </div>
                    <p v-if="passwordError" :id="passwordErrorId" class="w-fit max-w-full break-words rounded-brutal bg-brutal-destructive px-2 py-1 text-sm font-bold text-brutal-destructive-foreground">
{{ passwordError }}
</p>
                </div>
                <Button type="submit" variant="primary" class="w-full whitespace-normal break-words" :loading="submitting">
{{ resolvedSignIn }}
</Button>
            </form>
        </CardContent>
        <CardFooter class="justify-center">
            <p class="flex w-full min-w-0 flex-wrap items-center justify-center gap-1 text-center text-sm font-medium text-brutal-muted-foreground">
                {{ resolvedNoAccount }}
                <Button type="button" variant="link" class="min-w-0 whitespace-normal break-words font-bold underline decoration-brutal-primary underline-offset-2" @click="emit('register-click')">
                    {{ resolvedRegister }}
                </Button>
            </p>
        </CardFooter>
    </Card>
</template>
