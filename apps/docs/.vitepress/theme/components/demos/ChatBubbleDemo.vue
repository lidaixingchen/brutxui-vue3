<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button, ChatBubble, ChatContainer, Label, RadioGroup, RadioGroupItem, Toggle, type ChatMessage } from 'brutx-ui-vue'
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

const colorId = useId()
const sizeId = useId()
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
                <div class="space-y-1">
                    <p :id="colorId" class="text-sm font-bold">{{ text('配色', 'Color') }}</p>
                    <RadioGroup v-model="color" :aria-labelledby="colorId" orientation="horizontal" class="flex flex-wrap gap-x-3 gap-y-2">
                        <div v-for="item in colors" :key="item.value" class="flex items-center gap-1">
                            <RadioGroupItem :id="`${colorId}-${item.value}`" :value="item.value" />
                            <Label :for="`${colorId}-${item.value}`">{{ item.label }}</Label>
                        </div>
                    </RadioGroup>
                </div>
                <div class="space-y-1">
                    <p :id="sizeId" class="text-sm font-bold">{{ text('尺寸', 'Size') }}</p>
                    <RadioGroup v-model="size" :aria-labelledby="sizeId" orientation="horizontal" class="flex flex-wrap gap-x-3 gap-y-2">
                        <div v-for="item in sizes" :key="item.value" class="flex items-center gap-1">
                            <RadioGroupItem :id="`${sizeId}-${item.value}`" :value="item.value" />
                            <Label :for="`${sizeId}-${item.value}`">{{ item.label }}</Label>
                        </div>
                    </RadioGroup>
                </div>
                <ChatBubble
                    :message="{ id: 'sample', variant: 'sent', name: text('我', 'Me'), content: text('可以开印了。', 'Ready to print.'), status: 'read' }"
                    :color="color"
                    :size="size"
                />
            </div>
        </div>
    </div>
</template>
