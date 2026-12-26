<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, MessageBox, useMessageBox, type MessageBoxType } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'
import { focusDemoTrigger } from '@/theme/lib/utils'

const { text } = useI18n()
const box = useMessageBox()
const isDeclarativeOpen = ref(false)
const declarativeType = ref<MessageBoxType>('warning')
const lastAction = ref('')
const examples = computed(() => ({
    info: { label: text('信息', 'Info'), variant: 'secondary' },
    success: { label: text('成功', 'Success'), variant: 'success' },
    warning: { label: text('警告', 'Warning'), variant: 'primary' },
    error: { label: text('错误', 'Error'), variant: 'danger' },
} as const))

function openDeclarative(type: MessageBoxType) {
    declarativeType.value = type
    isDeclarativeOpen.value = true
}

function recordDecision(confirmed: boolean) {
    lastAction.value = confirmed ? text('已确认', 'Confirmed') : text('已取消', 'Cancelled')
}

async function handleConfirm() {
    const confirmed = await box.confirm(text('同步所有环境的配置？此操作无法撤销。', 'Sync settings across all environments? This cannot be undone.'), {
        title: text('同步设置', 'Sync settings'),
    })
    recordDecision(confirmed)
}

async function handleAlert() {
    await box.alert(text('所有节点的配置已更新。', 'Settings were updated on every node.'), {
        title: text('同步成功', 'Sync complete'),
        type: 'success',
    })
    lastAction.value = text('已关闭提示', 'Alert dismissed')
}

async function handlePrompt() {
    const result = await box.prompt(text('请输入新分支名称。', 'Enter a branch name.'), {
        title: text('创建分支', 'New branch'),
        inputValue: 'feature/brutx-v2',
        inputPlaceholder: text('例如 feat/search', 'e.g. feat/search'),
        inputPattern: /^[a-zA-Z0-9_\-/]+$/,
        inputErrorMessage: text('仅限英文字母、数字、下划线、短横线与斜杠。', 'Use letters A–Z, numbers, underscores, hyphens or slashes.'),
    })
    lastAction.value = result.action === 'confirm'
        ? text(`已提交分支名 ${result.value}`, `Submitted branch name ${result.value}`)
        : text('已取消输入', 'Input cancelled')
}

async function handleClear() {
    const confirmed = await box.confirm(text('清空当前构建缓存？', 'Clear the current build cache?'), {
        title: text('清空缓存', 'Clear cache'),
        type: 'error',
        confirmButtonText: text('清空', 'Clear'),
        cancelButtonText: text('保留', 'Keep'),
    })
    lastAction.value = confirmed ? text('已选择清空', 'Clear selected') : text('已保留缓存', 'Cache kept')
}
</script>

<template>
    <div class="min-w-0 space-y-6 wrap-anywhere">
        <div>
            <h3 class="mb-3 text-sm font-black text-brutal-fg">{{ text('声明式组件', 'Declarative component') }} · MessageBox</h3>
            <div class="flex flex-wrap gap-3">
                <Button
                    v-for="(example, type) in examples"
                    :key="type"
                    :variant="example.variant"
                    aria-haspopup="dialog"
                    @click.capture="focusDemoTrigger"
                    @click="openDeclarative(type)"
                >
                    {{ example.label }}
                </Button>
            </div>
        </div>

        <div>
            <h3 class="mb-3 text-sm font-black text-brutal-fg">{{ text('组合式调用', 'Composable') }} · useMessageBox</h3>
            <div class="flex flex-wrap gap-3">
                <Button variant="outline" aria-haspopup="dialog" @click.capture="focusDemoTrigger" @click="handleConfirm">{{ text('确认', 'Confirm') }}</Button>
                <Button variant="outline" aria-haspopup="dialog" @click.capture="focusDemoTrigger" @click="handleAlert">{{ text('提示', 'Alert') }}</Button>
                <Button variant="outline" aria-haspopup="dialog" @click.capture="focusDemoTrigger" @click="handlePrompt">{{ text('输入校验', 'Prompt') }}</Button>
                <Button variant="outline" aria-haspopup="dialog" @click.capture="focusDemoTrigger" @click="handleClear">{{ text('清空缓存', 'Clear cache') }}</Button>
            </div>
        </div>

        <div role="status" aria-atomic="true" class="p-3 border-2 border-brutal bg-brutal-muted text-sm">
            <span class="font-black mr-2 text-brutal-fg">{{ text('操作结果', 'Result') }}</span>
            <span class="text-brutal-muted-foreground font-semibold">{{ lastAction || text('选择一个按钮打开消息框。', 'Choose a button to open a message box.') }}</span>
        </div>

        <MessageBox
            v-model:open="isDeclarativeOpen"
            :title="examples[declarativeType].label"
            :message="text('此消息框由模板中的 MessageBox 组件控制。', 'This dialog uses the MessageBox component in the template.')"
            :type="declarativeType"
            @confirm="recordDecision(true)"
            @cancel="recordDecision(false)"
        />
    </div>
</template>
