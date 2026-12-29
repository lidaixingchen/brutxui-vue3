<script setup lang="ts">
import { ref } from 'vue'
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputItemText, TagsInputItemDelete } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const examples = ref([
    { label: text('默认标签', 'Default tags'), variant: 'default' as const, tags: ['vue', 'tailwind', 'brutalism'] },
    { label: text('主要标签', 'Primary tags'), variant: 'primary' as const, tags: ['typescript', 'vite', 'cva'] },
    { label: text('次要标签', 'Secondary tags'), variant: 'secondary' as const, tags: ['reka-ui', 'lucide', 'pnpm'] },
    { label: text('强调标签', 'Accent tags'), variant: 'accent' as const, tags: ['neo-brutalism', 'design', 'tokens'] },
    { label: text('风险标签', 'Risk tags'), variant: 'danger' as const, tags: ['bug', 'deprecated', 'breaking'] },
    { label: text('完成标签', 'Success tags'), variant: 'success' as const, tags: ['stable', 'tested', 'released'] },
    { label: text('文章标签', 'Article tags'), variant: 'primary' as const, tags: ['vue', 'a11y'] },
])
</script>

<template>
    <div class="w-full min-w-0 max-w-sm space-y-6">
        <DemoField v-for="example in examples" :key="example.label" v-slot="{ id }" :label="example.label">
            <TagsInput
                :model-value="example.tags"
                :aria-label="example.label"
                @update:model-value="example.tags = $event.map(String)"
            >
                <TagsInputItem v-for="tag in example.tags" :key="tag" :value="tag" :variant="example.variant">
                    <TagsInputItemText>{{ tag }}</TagsInputItemText>
                    <TagsInputItemDelete />
                </TagsInputItem>
                <TagsInputInput :id="id" :placeholder="text('输入后按回车', 'Type and press Enter')" />
            </TagsInput>
        </DemoField>
    </div>
</template>
