<script setup lang="ts">
import { useId } from 'vue'
import { AlertDialogRoot, DialogRoot } from 'reka-ui'
import { DialogContent, DialogDescription, DialogTitle } from 'brutx-ui-vue/dialog'
import { AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from 'brutx-ui-vue/alert-dialog'
import { SheetContent, SheetDescription, SheetTitle } from 'brutx-ui-vue/sheet'

const title = useId()
const description = useId()
</script>

<template>
    <DialogRoot>
        <DialogContent :aria-labelledby="title" :aria-describedby="description">
            <DialogTitle :id="title">个人设置</DialogTitle>
            <DialogDescription :id="description">编辑个人资料</DialogDescription>
        </DialogContent>
    </DialogRoot>
    <AlertDialogRoot>
        <AlertDialogContent>
            <AlertDialogTitle :id="`${title}-alert`">确认修改</AlertDialogTitle>
            <AlertDialogDescription :id="`${description}-alert`">保存后立即生效</AlertDialogDescription>
        </AlertDialogContent>
    </AlertDialogRoot>
    <DialogRoot>
        <SheetContent>
            <SheetTitle :id="`${title}-sheet`">预览资料</SheetTitle>
            <SheetDescription :id="`${description}-sheet`">查看公开信息</SheetDescription>
        </SheetContent>
    </DialogRoot>
</template>
