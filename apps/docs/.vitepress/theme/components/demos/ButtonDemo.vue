<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button, Label, Switch } from 'brutx-ui-vue'
import { RotateCcw, Star } from '@lucide/vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const pendingId = useId()
const variants = computed(() => ({
    default: text('默认', 'Default'),
    primary: text('主要', 'Primary'),
    secondary: text('次要', 'Secondary'),
    accent: text('强调', 'Accent'),
    danger: text('危险', 'Danger'),
    success: text('成功', 'Success'),
    outline: text('轮廓', 'Outline'),
    ghost: text('幽灵', 'Ghost'),
    link: text('链接', 'Link'),
}))
const sizes = computed(() => ({
    sm: text('小', 'Small'),
    default: text('默认', 'Default'),
    lg: text('大', 'Large'),
    xl: text('超大', 'XL'),
    icon: text('图标', 'Icon'),
}))
const flairs = computed(() => ({
    stacked: text('多层投影', 'Stacked'),
    hazard: text('警戒斜纹', 'Hazard'),
    ticket: text('票据撕口', 'Ticket'),
}))

const variant = ref<keyof typeof variants.value>('primary')
const size = ref<keyof typeof sizes.value>('default')
const flair = ref<keyof typeof flairs.value | 'none'>('none')
const pending = ref(true)
const choiceClasses = 'aria-pressed:underline aria-pressed:decoration-2 aria-pressed:underline-offset-4'

function startPending(event: MouseEvent) {
    pending.value = true
    const button = event.currentTarget
    if (button instanceof HTMLElement && button.matches(':focus-visible')) {
        button.ownerDocument.getElementById(pendingId)?.focus()
    }
}

function reset() {
    variant.value = 'primary'
    size.value = 'default'
    flair.value = 'none'
}
</script>

<template>
    <div class="w-full min-w-0 space-y-6">
        <div class="space-y-3" role="group" :aria-label="text('变体', 'Variant')">
            <p class="text-sm font-bold tracking-wide">{{ text('变体', 'Variant') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Button
                    v-for="(label, key) in variants"
                    :key="key"
                    :variant="key"
                    :pressed="variant === key"
                    :class="choiceClasses"
                    @click="variant = key"
                >
                    {{ label }}
                </Button>
            </div>
        </div>

        <div class="space-y-3" role="group" :aria-label="text('尺寸', 'Size')">
            <p class="text-sm font-bold tracking-wide">{{ text('尺寸', 'Size') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Button
                    v-for="(label, key) in sizes"
                    :key="key"
                    :size="key"
                    :pressed="size === key"
                    :variant="key === 'icon' && size === key ? 'accent' : 'default'"
                    :class="choiceClasses"
                    :aria-label="key === 'icon' ? label : undefined"
                    @click="size = key"
                >
                    <Star v-if="key === 'icon'" class="size-4" aria-hidden="true" />
                    <template v-else>{{ label }}</template>
                </Button>
            </div>
        </div>

        <div class="space-y-3" role="group" :aria-label="text('装饰形态', 'Flair')">
            <p class="text-sm font-bold tracking-wide">{{ text('装饰形态', 'Flair') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Button
                    v-for="(label, key) in flairs"
                    :key="key"
                    :flair="key"
                    :pressed="flair === key"
                    :class="choiceClasses"
                    @click="flair = flair === key ? 'none' : key"
                >
                    {{ label }}
                </Button>
            </div>
        </div>

        <div class="space-y-3 border-y-3 border-brutal py-5">
            <p role="status" aria-atomic="true" class="text-sm font-bold wrap-anywhere">
                {{ variants[variant] }} · {{ sizes[size] }} · {{ flair === 'none' ? text('基础样式', 'Plain') : flairs[flair] }}
            </p>
            <div class="flex flex-wrap items-center gap-3">
                <Button :variant="variant" :size="size" :flair="flair" :aria-label="text('重置样式', 'Reset styles')" @click="reset">
                    <RotateCcw v-if="size === 'icon'" class="size-4" aria-hidden="true" />
                    <template v-else>{{ text('重置样式', 'Reset styles') }}</template>
                </Button>
                <Button disabled>{{ text('禁用', 'Disabled') }}</Button>
            </div>
        </div>

        <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-3">
                <Label :for="pendingId">{{ text('提交等待状态', 'Pending state') }}</Label>
                <Switch :id="pendingId" v-model="pending" />
            </div>
            <div class="flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" :loading="pending" @click="startPending">
                    <template v-if="!pending">{{ text('提交', 'Submit') }}</template>
                </Button>
                <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    :loading="pending"
                    :pending-text="text('保存中…', 'Saving…')"
                    @click="startPending"
                >
                    <template v-if="!pending">{{ text('保存', 'Save') }}</template>
                </Button>
                <Button type="submit" size="sm" variant="secondary" :loading="pending" @click="startPending">
                    {{ text('上传', 'Upload') }}
                </Button>
            </div>
        </div>
    </div>
</template>
