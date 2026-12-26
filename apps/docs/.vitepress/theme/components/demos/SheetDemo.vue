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
const enabled = ref(true)
const draft = ref(enabled.value)

function resetDraft(open: boolean) {
    if (open) draft.value = enabled.value
}
</script>

<template>
    <div class="space-y-4">
        <Sheet @update:open="resetDraft">
            <SheetTrigger as-child>
                <Button>{{ text('打开抽屉', 'Open sheet') }}</Button>
            </SheetTrigger>
            <SheetContent side="right">
                <SheetHeader>
                    <SheetTitle>{{ text('通知', 'Alerts') }}</SheetTitle>
                    <SheetDescription>{{ text('仅更改此示例的设置。', 'Changes apply only to this demo.') }}</SheetDescription>
                </SheetHeader>
                <div class="flex flex-wrap items-center justify-between gap-3 py-5">
                    <Label :for="id" class="min-w-0 wrap-anywhere">{{ text('每周摘要', 'Weekly digest') }}</Label>
                    <Switch :id="id" v-model="draft" />
                </div>
                <SheetFooter class="flex-wrap">
                    <SheetClose as-child>
                        <Button variant="outline">{{ text('取消', 'Cancel') }}</Button>
                    </SheetClose>
                    <SheetClose as-child>
                        <Button variant="primary" @click="enabled = draft">{{ text('保存', 'Save') }}</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
        <p role="status" aria-atomic="true" class="text-sm font-bold">
            {{ enabled ? text('每周摘要已开启', 'Weekly digest on') : text('每周摘要已关闭', 'Weekly digest off') }}
        </p>
    </div>
</template>
