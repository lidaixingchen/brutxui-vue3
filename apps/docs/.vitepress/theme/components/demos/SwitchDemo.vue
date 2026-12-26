<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Label, Switch } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const basicEnabled = ref(false)
const primaryEnabled = ref(true)
const secondaryEnabled = ref(true)
const labelsEnabled = ref(true)
const soundEnabled = ref(true)
const customLabelsEnabled = ref(true)
const symbolLabelsEnabled = ref(false)
const smallEnabled = ref(false)
const mediumEnabled = ref(true)
const largeEnabled = ref(true)
const formSwitchId = useId()
const formResult = ref('')

function readForm(event: Event) {
    const form = event.currentTarget as HTMLFormElement
    formResult.value = `notifications = ${new FormData(form).get('notifications')}`
}
</script>

<template>
    <div class="w-full min-w-0 space-y-6 wrap-anywhere">
        <div>
            <h4 class="mb-2 font-mono text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase">{{ text('滑动开关', 'Switches') }}</h4>
            <div class="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
                <DemoField v-slot="{ id }" inline :label="text('自动同步', 'Auto sync')">
                    <Switch :id="id" v-model="basicEnabled" />
                </DemoField>
                <DemoField v-slot="{ id }" inline :label="text('主要主题色', 'Primary')">
                    <Switch :id="id" v-model="primaryEnabled" variant="primary" />
                </DemoField>
                <DemoField v-slot="{ id }" inline :label="text('辅助主题色', 'Secondary')">
                    <Switch :id="id" v-model="secondaryEnabled" variant="secondary" />
                </DemoField>
            </div>
        </div>
        <div>
            <h4 class="mb-2 font-mono text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase">{{ text('状态标签与音效', 'Status and sound') }}</h4>
            <div class="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
                <DemoField v-slot="{ id }" inline :label="text('当前状态 (I / O)', 'Status (I / O)')">
                    <Switch :id="id" v-model="labelsEnabled" show-labels />
                </DemoField>
                <DemoField v-slot="{ id }" inline :label="text('切换音效', 'Sound on toggle')">
                    <Switch :id="id" v-model="soundEnabled" variant="accent" show-labels sound />
                </DemoField>
            </div>
        </div>
        <div>
            <h4 class="mb-2 font-mono text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase">{{ text('自定义状态标签', 'Custom labels') }}</h4>
            <div class="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
                <DemoField v-slot="{ id }" inline :label="text('文字（开 / 关）', 'Text (ON / OFF)')">
                    <Switch :id="id" v-model="customLabelsEnabled" show-labels :checked-label="text('开', 'ON')" :unchecked-label="text('关', 'OFF')" />
                </DemoField>
                <DemoField v-slot="{ id }" inline :label="text('符号（✓ / ×）', 'Symbols (✓ / ×)')">
                    <Switch :id="id" v-model="symbolLabelsEnabled" variant="secondary" show-labels checked-label="✓" unchecked-label="×" />
                </DemoField>
            </div>
        </div>
        <div>
            <h4 class="mb-2 font-mono text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase">{{ text('尺寸', 'Sizes') }}</h4>
            <div class="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
                <DemoField v-slot="{ id }" inline :label="text('小号', 'Small')">
                    <Switch :id="id" v-model="smallEnabled" size="sm" show-labels />
                </DemoField>
                <DemoField v-slot="{ id }" inline :label="text('标准', 'Default')">
                    <Switch :id="id" v-model="mediumEnabled" show-labels />
                </DemoField>
                <DemoField v-slot="{ id }" inline :label="text('大号', 'Large')">
                    <Switch :id="id" v-model="largeEnabled" size="lg" show-labels />
                </DemoField>
            </div>
        </div>
        <div>
            <h4 class="mb-2 font-mono text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase">{{ text('原生表单', 'Native form') }}</h4>
            <form class="space-y-3" @submit.prevent="readForm" @reset="formResult = text('表单已重置', 'Form reset')">
                <div class="flex min-w-0 items-center gap-3">
                    <Switch
                        :id="formSwitchId"
                        name="notifications"
                        value="enabled"
                        default-value
                        required
                        show-labels
                        :checked-label="text('开', 'ON')"
                        :unchecked-label="text('关', 'OFF')"
                        @update:model-value="formResult = ''"
                    />
                    <Label :for="formSwitchId" required>{{ text('接收通知', 'Alerts') }}</Label>
                </div>
                <div class="flex flex-wrap items-center gap-3">
                    <Button type="submit" size="sm">{{ text('读取表单', 'Read form') }}</Button>
                    <Button type="reset" variant="outline" size="sm">{{ text('重置', 'Reset') }}</Button>
                </div>
                <p class="font-mono text-xs text-brutal-muted-foreground" role="status">
                    {{ formResult || text('提交后查看表单值', 'Submit to see the form value') }}
                </p>
            </form>
        </div>
        <div>
            <h4 class="mb-2 font-mono text-xs font-bold tracking-wider text-brutal-muted-foreground uppercase">{{ text('禁用状态', 'Disabled') }}</h4>
            <div class="flex flex-wrap items-center gap-6">
                <Switch disabled :aria-label="text('自动同步', 'Auto sync')" />
                <Switch disabled default-value show-labels :aria-label="text('接收通知', 'Receive notifications')" />
            </div>
        </div>
    </div>
</template>
