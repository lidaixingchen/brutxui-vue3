<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, ChatBubble, ChatContainer, Toggle, type ChatMessage } from 'brutx-ui-vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const showAvatar = ref(true)
const showTimestamp = ref(true)
const delivered = ref(false)
const messages = computed<ChatMessage[]>(() => [
    { id: 'proof', variant: 'system', content: text('第二版校样已上传', 'Proof 2 uploaded') },
    {
        id: 'paper', variant: 'received', name: text('小林', 'Lin'), timestamp: '14:01',
        content: text('这张海报用哪种纸？', 'Which paper should we use for this poster?'),
    },
    {
        id: 'order', variant: 'sent', name: text('我', 'Me'), timestamp: '14:02',
        content: text('用米白色的。\n先印两张看看。', 'Ivory, please.\nLet’s print two copies first.'),
        status: delivered.value ? 'delivered' : 'failed',
    },
])

const colors = computed(() => [
    { value: 'default', label: text('默认', 'Default') },
    { value: 'primary', label: text('主色', 'Primary') },
    { value: 'accent', label: text('强调', 'Accent') },
] as const)
const sizes = computed(() => [
    { value: 'sm', label: text('小号', 'Small') },
    { value: 'default', label: text('中号', 'Medium') },
    { value: 'lg', label: text('大号', 'Large') },
] as const)
const color = ref<(typeof colors.value)[number]['value']>('accent')
const size = ref<(typeof sizes.value)[number]['value']>('default')
</script>

<template>
    <div class="@container mx-auto w-full min-w-0 max-w-lg space-y-6 wrap-anywhere">
        <div class="rounded-brutal border-3 border-brutal bg-brutal-bg text-brutal-fg shadow-brutal">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b-3 border-brutal bg-brutal-accent p-2 text-brutal-accent-foreground @sm:px-4">
                <h3 class="text-base font-black">{{ text('海报校样', 'Poster proof') }}</h3>
                <div class="flex flex-wrap gap-2">
                    <Toggle v-model="showAvatar" size="sm" variant="outline">{{ text('头像', 'Avatars') }}</Toggle>
                    <Toggle v-model="showTimestamp" size="sm" variant="outline">{{ text('时间', 'Times') }}</Toggle>
                </div>
            </div>
            <ChatContainer
                :messages="messages"
                :show-avatar="showAvatar"
                :show-timestamp="showTimestamp"
                class="p-3 @sm:p-5"
            />
            <div class="flex flex-wrap items-center justify-end gap-2 border-t-3 border-brutal p-2 @sm:px-4">
                <span role="status" class="me-auto text-sm font-bold">
                    {{ delivered ? text('已送达', 'Delivered') : text('本地演示', 'Local demo') }}
                </span>
                <Button type="button" size="sm" :variant="delivered ? 'secondary' : 'default'" @click="delivered = !delivered">
                    {{ delivered ? text('重置对话', 'Reset chat') : text('重新发送', 'Retry send') }}
                </Button>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-base font-black">{{ text('发出消息的样式', 'Outgoing message style') }}</h3>
            <div class="space-y-4 rounded-brutal border-3 border-brutal bg-brutal-bg p-3 text-brutal-fg shadow-brutal @sm:p-4">
                <DemoChoices v-model="color" :label="text('配色', 'Color')" :options="colors" label-placement="above" />
                <DemoChoices v-model="size" :label="text('尺寸', 'Size')" :options="sizes" label-placement="above" />
                <ChatBubble
                    :message="{ id: 'sample', variant: 'sent', name: text('我', 'Me'), content: text('可以开印了。', 'Ready to print.'), status: 'read' }"
                    :color="color"
                    :size="size"
                />
            </div>
        </div>
    </div>
</template>
