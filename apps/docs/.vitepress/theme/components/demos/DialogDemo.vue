<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import {
    Button, DialogContent, DialogDescription, DialogEnhanced, DialogFooter, DialogHeader, DialogTitle,
    Input, Label, Switch,
} from 'brutx-ui-vue'
import { Form } from 'brutx-ui-vue/form'
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const nameId = useId()
const visibilityId = useId()
const defaultName = 'Alex'
const name = ref(defaultName)
const isPublic = ref(false)
const visibility = computed(() => isPublic.value ? text('公开', 'Public') : text('私密', 'Private'))
const editing = ref(false)
const draftName = ref(name.value)
const draftPublic = ref(isPublic.value)

function editName(open: boolean) {
    if (open) draftName.value = name.value
    editing.value = open
}

function saveName() {
    const next = draftName.value.trim()
    if (!next) return
    name.value = next
    editing.value = false
}

function editVisibility(open: boolean) {
    if (open) draftPublic.value = isPublic.value
}

function resetProfile() {
    name.value = defaultName
    isPublic.value = false
}
</script>

<template>
    <div class="min-w-0 space-y-4">
        <div class="flex flex-wrap items-center gap-3">
            <Dialog :open="editing" @update:open="editName">
                <DialogTrigger as-child>
                    <Button variant="primary">{{ text('编辑昵称', 'Edit name') }}</Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{{ text('编辑昵称', 'Edit name') }}</DialogTitle>
                        <DialogDescription>
                            {{ text('保存后，示例资料将显示新昵称。', 'Save to update the name on this sample profile.') }}
                        </DialogDescription>
                    </DialogHeader>
                    <Form class="min-w-0 space-y-5 pt-5" @submit="saveName">
                        <div class="grid gap-3">
                            <Label :for="nameId">{{ text('昵称', 'Display name') }}</Label>
                            <Input :id="nameId" v-model="draftName" required autocomplete="off" />
                        </div>
                        <DialogFooter>
                            <DialogClose as-child>
                                <Button type="button" variant="outline">{{ text('取消', 'Cancel') }}</Button>
                            </DialogClose>
                            <Button type="submit" variant="primary" :disabled="!draftName.trim()">{{ text('保存', 'Save') }}</Button>
                        </DialogFooter>
                    </Form>
                </DialogContent>
            </Dialog>

            <Dialog>
                <DialogTrigger as-child>
                    <Button variant="outline">{{ text('重置 · sm', 'Reset · sm') }}</Button>
                </DialogTrigger>
                <DialogContent size="sm">
                    <DialogHeader>
                        <DialogTitle>{{ text('重置资料？', 'Reset profile?') }}</DialogTitle>
                        <DialogDescription>
                            {{ text(`昵称将恢复为 ${defaultName}，资料将设为私密。`, `Set the name back to ${defaultName} and make the profile private.`) }}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose as-child>
                            <Button variant="outline">{{ text('取消', 'Cancel') }}</Button>
                        </DialogClose>
                        <DialogClose as-child>
                            <Button variant="danger" @click="resetProfile">{{ text('重置', 'Reset') }}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog @update:open="editVisibility">
                <DialogTrigger as-child>
                    <Button variant="outline">{{ text('权限 · lg', 'Access · lg') }}</Button>
                </DialogTrigger>
                <DialogContent size="lg">
                    <DialogHeader>
                        <DialogTitle>{{ text('资料可见性', 'Profile visibility') }}</DialogTitle>
                        <DialogDescription>
                            {{ text('只影响此示例的预览状态。', 'This setting only affects the preview.') }}
                        </DialogDescription>
                    </DialogHeader>
                    <div class="flex flex-wrap items-center justify-between gap-3 py-5">
                        <Label :for="visibilityId">{{ text('公开资料', 'Public profile') }}</Label>
                        <Switch :id="visibilityId" v-model="draftPublic" />
                    </div>
                    <DialogFooter>
                        <DialogClose as-child>
                            <Button variant="outline">{{ text('取消', 'Cancel') }}</Button>
                        </DialogClose>
                        <DialogClose as-child>
                            <Button variant="primary" @click="isPublic = draftPublic">{{ text('应用', 'Apply') }}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog>
                <DialogTrigger as-child>
                    <Button variant="outline">{{ text('预览 · xl', 'View · xl') }}</Button>
                </DialogTrigger>
                <DialogContent size="xl">
                    <DialogHeader>
                        <DialogTitle>{{ text('资料预览', 'Profile preview') }}</DialogTitle>
                        <DialogDescription>{{ text('这里显示已保存的设置。', 'Your saved settings appear here.') }}</DialogDescription>
                    </DialogHeader>
                    <dl class="grid min-w-0 gap-3 py-5 wrap-anywhere sm:grid-cols-2">
                        <div>
                            <dt>{{ text('昵称', 'Display name') }}</dt>
                            <dd class="font-bold">{{ name }}</dd>
                        </div>
                        <div>
                            <dt>{{ text('可见性', 'Visibility') }}</dt>
                            <dd class="font-bold">{{ visibility }}</dd>
                        </div>
                    </dl>
                    <DialogFooter>
                        <DialogClose as-child>
                            <Button variant="outline">{{ text('关闭', 'Close') }}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog>
                <DialogTrigger as-child>
                    <Button variant="accent">{{ text('百叶窗入场', 'Shutter') }}</Button>
                </DialogTrigger>
                <DialogContent entrance="shutter" size="lg">
                    <DialogHeader>
                        <DialogTitle>{{ text('百叶窗入场', 'Shutter entrance') }}</DialogTitle>
                        <DialogDescription>
                            {{ text('面板像百叶窗一样展开。开启减少动态效果后，面板会直接出现。', 'The panel opens like a shutter. With reduced motion on, it appears immediately.') }}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose as-child>
                            <Button variant="outline">{{ text('关闭', 'Close') }}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog>
                <DialogTrigger as-child>
                    <Button type="button" variant="outline">{{ text('移动与缩放', 'Move and resize') }}</Button>
                </DialogTrigger>
                <DialogEnhanced draggable resizable drag-handle=".dialog-header">
                    <DialogHeader class="dialog-header">
                        <DialogTitle>{{ text('调整预览窗口', 'Adjust the preview') }}</DialogTitle>
                        <DialogDescription>
                            {{ text('拖动标题栏移动窗口，拖动任一角调整大小。', 'Drag the header to move the window or a corner to resize it.') }}
                        </DialogDescription>
                    </DialogHeader>
                    <p class="py-5 font-bold wrap-anywhere">{{ name }} · {{ visibility }}</p>
                    <DialogFooter>
                        <DialogClose as-child>
                            <Button type="button" variant="primary">{{ text('完成', 'Done') }}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogEnhanced>
            </Dialog>
        </div>
        <p role="status" aria-atomic="true" class="text-sm font-bold wrap-anywhere">{{ name }} · {{ visibility }}</p>
    </div>
</template>
