<script setup lang="ts">
import { ref, useId } from 'vue'
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const id = useId()
const buttonFile: TreeNode = { id: 'button', label: 'Button.vue' }

const nodes: TreeNode[] = [
    {
        id: 'src',
        label: 'src',
        children: [
            {
                id: 'components',
                label: 'components',
                children: [
                    buttonFile,
                    { id: 'input', label: 'Input.vue' },
                ],
            },
            {
                id: 'composables',
                label: 'composables',
                children: [
                    { id: 'useToast', label: 'useToast.ts' },
                ],
            },
            { id: 'index', label: 'index.ts' },
        ],
    },
    {
        id: 'public',
        label: 'public',
        children: [
            { id: 'favicon', label: 'favicon.ico' },
        ],
    },
    { id: 'pkg', label: 'package.json' },
]

const selected = ref<TreeNode>(buttonFile)
const current = ref<TreeNode | null>(null)

const checkboxNodes: TreeNode[] = [
    {
        id: 'docs',
        label: 'docs',
        children: [
            { id: 'guide', label: 'guide.md' },
            { id: 'api', label: 'api.md', disabled: true },
            { id: 'faq', label: 'faq.md' },
        ],
    },
    {
        id: 'assets',
        label: 'assets',
        children: [
            { id: 'logo', label: 'logo.svg' },
            { id: 'cover', label: 'cover.png' },
        ],
    },
]

const checkedIds = ref<string[]>(['guide'])
</script>

<template>
    <div class="grid w-full max-w-sm grid-cols-1 gap-6">
        <section class="rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
            <p :id="`${id}-project`" class="border-b-3 border-brutal bg-brutal-accent px-3 py-2 text-sm font-black text-brutal-accent-foreground">
                {{ text('项目文件', 'Project files') }}
            </p>
            <TreeView
                :aria-labelledby="`${id}-project`"
                :model-value="selected.id"
                :nodes="nodes"
                :default-expanded="['src', 'components']"
                class="p-1 sm:p-3"
                @select="selected = $event"
            />
            <p role="status" class="border-t-3 border-brutal px-3 py-2 text-xs font-bold wrap-anywhere">
                {{ text('已选择', 'Selected') }} · {{ selected.label }}
            </p>
        </section>
        <section class="rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
            <p :id="`${id}-resources`" class="border-b-3 border-brutal bg-brutal-accent px-3 py-2 text-sm font-black text-brutal-accent-foreground">
                {{ text('资源复选', 'Resources') }}
            </p>
            <TreeView
                v-model:checked-ids="checkedIds"
                :aria-labelledby="`${id}-resources`"
                :model-value="current?.id"
                :nodes="checkboxNodes"
                selection-mode="checkbox"
                :default-expanded="['docs', 'assets']"
                class="p-1 sm:p-3"
                @select="current = $event"
            />
            <p role="status" class="grid gap-1 border-t-3 border-brutal px-3 py-2 text-xs font-bold wrap-anywhere">
                <span>{{ text('已勾选', 'Checked') }} · {{ checkedIds.length }}</span>
                <span v-if="current">{{ text('当前节点', 'Current') }} · {{ current.label }}</span>
            </p>
        </section>
    </div>
</template>
