<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast, ToastContainer, Toast, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const PREVIEW_DURATION_MS = 10000
const { addToast, success, error, warning, info } = useToast()

const pauseOnHover = ref(true)
const timedDescription = computed(() => pauseOnHover.value
    ? text('悬停时暂停。', 'Hover to pause.')
    : text('悬停时继续计时。', 'The timer keeps running.'))
</script>

<template>
    <div class="w-full min-w-0 space-y-6 wrap-anywhere">
        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('变体', 'Variants') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Button @click="addToast({ variant: 'default', title: text('默认', 'Default'), description: text('这是一条默认提示。', 'Your draft is ready.') })">{{ text('默认', 'Default') }}</Button>
                <Button variant="success" @click="success(text('成功', 'Success'), text('操作已成功完成。', 'Changes saved.'))">{{ text('成功', 'Success') }}</Button>
                <Button variant="danger" @click="error(text('错误', 'Error'), text('发生了一些错误。', 'Could not save changes.'))">{{ text('错误', 'Error') }}</Button>
                <Button variant="primary" @click="warning(text('警告', 'Warning'), text('请小心操作。', 'Review your changes first.'))">{{ text('警告', 'Warning') }}</Button>
                <Button variant="secondary" @click="info(text('提示', 'Info'), text('这是一条有用的信息。', 'New updates are available.'))">{{ text('提示', 'Info') }}</Button>
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('尺寸', 'Sizes') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Button variant="outline" size="sm" @click="addToast({ variant: 'success', size: 'sm', title: text('小', 'Small'), description: text('紧凑型提示。', 'Compact toast.') })">{{ text('小', 'Small') }}</Button>
                <Button variant="outline" size="default" @click="addToast({ variant: 'success', size: 'default', title: text('默认', 'Default'), description: text('标准提示。', 'Standard toast.') })">{{ text('默认', 'Default') }}</Button>
                <Button variant="outline" size="lg" @click="addToast({ variant: 'success', size: 'lg', title: text('大', 'Large'), description: text('宽敞型提示。', 'Large toast.') })">{{ text('大', 'Large') }}</Button>
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('悬停暂停', 'Pause on hover') }}</p>
            <p class="text-sm font-medium leading-relaxed text-brutal-muted-foreground">
                {{ text('打开一条 10 秒提示。开启暂停后，移入提示会暂停倒计时，移出后继续。', 'Show a toast for 10 seconds. With pause enabled, hover to stop the timer and move away to resume.') }}
            </p>
            <div class="flex flex-wrap items-center gap-3">
                <Button variant="accent" @click="addToast({ variant: 'info', title: text('计时提示', 'Timed toast'), duration: PREVIEW_DURATION_MS })">
                    {{ text('显示 10 秒', 'Show toast') }}
                </Button>
                <Button
                    :variant="pauseOnHover ? 'default' : 'outline'"
                    :aria-pressed="pauseOnHover"
                    @click="pauseOnHover = !pauseOnHover"
                >
                    {{ pauseOnHover ? text('暂停已开', 'Pause on') : text('暂停已关', 'Pause off') }}
                </Button>
            </div>
        </div>

        <ToastContainer v-slot="{ toasts }" position="bottom-right">
            <Toast
                v-for="{ toast, key, close } in toasts"
                :key="key"
                :variant="toast.variant"
                :size="toast.size"
                :title="toast.title"
                :description="toast.duration === PREVIEW_DURATION_MS ? timedDescription : toast.description"
                :duration="toast.duration"
                :count="toast.count"
                :pause-on-hover="pauseOnHover"
                @close="close"
            />
        </ToastContainer>
    </div>
</template>
