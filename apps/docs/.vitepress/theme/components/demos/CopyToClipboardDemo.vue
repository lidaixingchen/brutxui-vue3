<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { CopyToClipboard, Label, Textarea, useClipboard, useLocale } from 'brutx-ui-vue'
import { Check, Copy, X } from '@lucide/vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const { t } = useLocale()
const { isSupported } = useClipboard()
const content = ref('pnpm add brutx-ui-vue')
const inputId = useId()
const hintId = useId()
const variantsId = useId()
const sizesId = useId()
const variants = computed(() => ({
    default: text('默认', 'Default'),
    primary: text('主色', 'Primary'),
    outline: text('描边', 'Outline'),
}))
const sizes = computed(() => ({
    sm: text('小号', 'Small'),
    default: text('中号', 'Medium'),
    lg: text('大号', 'Large'),
}))
const iconLabel = computed(() => text('复制文本（图标按钮）', 'Copy text (icon button)'))
const samplesClass = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,--spacing(32)),1fr))] gap-4'
</script>

<template>
    <div class="w-full min-w-0 space-y-6">
        <div class="space-y-3">
            <Label :for="inputId">{{ text('要复制的内容', 'Text to copy') }}</Label>
            <Textarea
                :id="inputId"
                v-model="content"
                :aria-describedby="hintId"
                :placeholder="text('输入一些文字', 'Enter some text')"
                resize="vertical"
                class="min-h-28 font-mono"
            />
            <p :id="hintId" class="text-sm text-brutal-muted-foreground">
                {{ isSupported
                    ? text('下方按钮都复制这段文字。清空文本可查看禁用状态。', 'All buttons copy this text. Clear it to see the disabled state.')
                    : text('浏览器无法直接复制，请选中上方文字手动复制。', 'Clipboard access is unavailable. Select the text above and copy it manually.') }}
            </p>
            <div class="flex flex-wrap items-center gap-3">
                <CopyToClipboard :text="content" :disabled="!content" variant="primary">
                    <template #default="{ copied, failed }">
                        <span>{{ failed ? t('copyToClipboard.copyFailed') : copied ? t('copyToClipboard.copied') : text('复制上方文本', 'Copy text') }}</span>
                    </template>
                </CopyToClipboard>
                <CopyToClipboard
                    :text="content"
                    :disabled="!content"
                    :aria-label="iconLabel"
                    :title="iconLabel"
                    class="size-11 min-h-0 p-0"
                >
                    <template #default="{ copied, failed }">
                        <component :is="failed ? X : copied ? Check : Copy" class="size-5" aria-hidden="true" />
                    </template>
                </CopyToClipboard>
            </div>
        </div>

        <div class="space-y-3 border-t-3 border-brutal pt-4" role="group" :aria-labelledby="variantsId">
            <p :id="variantsId" class="font-bold">{{ text('变体', 'Variants') }}</p>
            <div :class="samplesClass">
                <div v-for="(label, key) in variants" :key="key" class="flex min-w-0 flex-col items-start gap-2">
                    <span :id="`${variantsId}-${key}`" class="text-sm font-bold">{{ label }}</span>
                    <CopyToClipboard
                        :text="content"
                        :disabled="!content"
                        :variant="key"
                        :aria-describedby="`${variantsId}-${key}`"
                    />
                </div>
            </div>
        </div>

        <div class="space-y-3" role="group" :aria-labelledby="sizesId">
            <p :id="sizesId" class="font-bold">{{ text('尺寸', 'Sizes') }}</p>
            <div :class="samplesClass">
                <div v-for="(label, key) in sizes" :key="key" class="flex min-w-0 flex-col items-start gap-2">
                    <span :id="`${sizesId}-${key}`" class="text-sm font-bold">{{ label }}</span>
                    <CopyToClipboard
                        :text="content"
                        :disabled="!content"
                        :size="key"
                        :aria-describedby="`${sizesId}-${key}`"
                    />
                </div>
            </div>
        </div>
    </div>
</template>
