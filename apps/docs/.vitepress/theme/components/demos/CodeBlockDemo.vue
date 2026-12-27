<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { CodeBlock, Label, RadioGroup, RadioGroupItem, Switch } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const languageId = useId()
const showNumbers = ref(true)
const PREVIEW_LINES = 5
const formats = {
    javascript: { label: 'JavaScript', filename: 'print.js' },
    typescript: { label: 'TypeScript', filename: 'print.ts' },
    python: { label: 'Python', filename: 'print.py' },
}
const language = ref<keyof typeof formats>('javascript')
const code = computed(() => {
    const jobs = [
        text('海报', 'Poster'),
        text('小册子', 'Zine'),
        text('贴纸', 'Sticker'),
    ]
    const queue = `[
    '${jobs.join("',\n    '")}',
]`

    if (language.value === 'python') {
        return `queue = ${queue}

for job in queue:
    print(job)`
    }
    const type = language.value === 'typescript' ? ': string[]' : ''
    return `const queue${type} = ${queue}

for (const job of queue) {
    console.log(job)
}`
})
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-xl space-y-4 wrap-anywhere">
        <div class="flex flex-wrap items-end justify-between gap-3">
            <div class="min-w-0 space-y-1">
                <p :id="languageId" class="text-sm font-bold">{{ text('编程语言', 'Language') }}</p>
                <RadioGroup v-model="language" orientation="horizontal" :aria-labelledby="languageId" class="flex flex-wrap gap-x-3 gap-y-2">
                    <div v-for="(format, value) in formats" :key="value" class="flex items-center gap-1">
                        <RadioGroupItem :id="`${languageId}-${value}`" :value="value" />
                        <Label :for="`${languageId}-${value}`">{{ format.label }}</Label>
                    </div>
                </RadioGroup>
            </div>
            <DemoField v-slot="{ id }" inline :label="text('显示行号', 'Line numbers')">
                <Switch :id="id" v-model="showNumbers" size="sm" />
            </DemoField>
        </div>
        <CodeBlock
            :code="code"
            :language="language"
            :filename="formats[language].filename"
            :max-lines="PREVIEW_LINES"
            :show-line-numbers="showNumbers"
        />
    </div>
</template>
