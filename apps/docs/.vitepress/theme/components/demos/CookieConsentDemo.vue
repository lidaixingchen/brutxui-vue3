<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Button, CookieConsent } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { isEn } = useI18n()
const copy = computed(() => isEn.value ? {
    description: 'Choose whether to accept cookies. Your choice applies only to this demo.',
    accepted: 'You accepted cookies.',
    declined: 'You declined cookies.',
    restart: 'Try again',
} : {
    description: '请选择是否接受 Cookie。本示例仅演示界面交互。',
    accepted: '已接受 Cookie。',
    declined: '已拒绝 Cookie。',
    restart: '再演示一次',
})

const visible = ref(true)
const result = ref<'accepted' | 'declined' | null>(null)
const demoRef = ref<HTMLDivElement | null>(null)
const resultRef = ref<HTMLParagraphElement | null>(null)

async function complete(choice: 'accepted' | 'declined') {
    result.value = choice
    await nextTick()
    resultRef.value?.focus()
}

async function restart() {
    visible.value = true
    result.value = null
    await nextTick()
    demoRef.value?.focus()
}
</script>

<template>
    <div ref="demoRef" class="w-full" tabindex="-1">
        <CookieConsent
            v-model="visible"
            :description="copy.description"
            class="relative inset-auto z-auto p-0"
            @accept="complete('accepted')"
            @decline="complete('declined')"
        />
        <div v-if="result" class="flex flex-col items-start gap-2">
            <p ref="resultRef" tabindex="-1" class="text-sm font-bold">{{ copy[result] }}</p>
            <Button size="sm" variant="outline" @click="restart">{{ copy.restart }}</Button>
        </div>
    </div>
</template>
