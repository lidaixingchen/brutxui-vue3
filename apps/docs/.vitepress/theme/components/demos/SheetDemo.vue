<script setup lang="ts">
import { ref, useId } from 'vue'
import {
    Button, Label, SheetContent, SheetDescription,
    SheetFooter, SheetHeader, SheetTitle, Switch,
} from 'brutx-ui-vue'
import { DialogClose as SheetClose, DialogRoot as Sheet, DialogTrigger as SheetTrigger } from 'reka-ui'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const id = useId()
const positions = [
    { side: 'right', zh: '右侧抽屉', en: 'Right sheet' },
    { side: 'left', zh: '左侧抽屉', en: 'Left sheet' },
    { side: 'top', zh: '顶部抽屉', en: 'Top sheet' },
    { side: 'bottom', zh: '底部抽屉', en: 'Bottom sheet' },
] as const
const enabled = ref(true)
const draft = ref(enabled.value)

function resetDraft(open: boolean) {
    if (open) draft.value = enabled.value
}
</script>

<template>
    <div class="space-y-4">
        <div class="flex flex-wrap gap-3">
            <Sheet v-for="{ side, zh, en } in positions" :key="side" @update:open="resetDraft">
                <SheetTrigger as-child>
                    <Button variant="outline">{{ text(zh, en) }}</Button>
                </SheetTrigger>
                <SheetContent :side="side">
                    <SheetHeader>
                        <SheetTitle>{{ text('通知', 'Alerts') }}</SheetTitle>
                        <SheetDescription>{{ text('仅更改此示例的设置。', 'Changes apply only to this demo.') }}</SheetDescription>
                    </SheetHeader>
                    <div class="flex flex-wrap items-center justify-between gap-3 py-5">
                        <Label :for="`${id}-${side}`" class="min-w-0 wrap-anywhere">{{ text('每周摘要', 'Weekly digest') }}</Label>
                        <Switch :id="`${id}-${side}`" v-model="draft" />
                    </div>
                    <SheetFooter>
                        <SheetClose as-child>
                            <Button variant="outline">{{ text('取消', 'Cancel') }}</Button>
                        </SheetClose>
                        <SheetClose as-child>
                            <Button variant="primary" @click="enabled = draft">{{ text('保存', 'Save') }}</Button>
                        </SheetClose>
                    </SheetFooter>
                </SheetContent>
            </Sheet>
        </div>
        <p role="status" aria-atomic="true" class="text-sm font-bold">
            {{ enabled ? text('每周摘要已开启', 'Weekly digest on') : text('每周摘要已关闭', 'Weekly digest off') }}
        </p>
    </div>
</template>
