<script setup lang="ts">
import { ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'

const inTrash = ref(false)
</script>

<template>
    <div class="grid min-w-0 justify-items-start gap-2">
        <Popconfirm
            :title="inTrash ? '还原草稿？' : '将草稿移入回收站？'"
            :confirm-button-type="inTrash ? 'primary' : 'destructive'"
            :confirm-button-text="inTrash ? '还原' : '移入回收站'"
            :cancelable="inTrash"
            @confirm="inTrash = !inTrash"
        >
            <Button type="button" :variant="inTrash ? 'outline' : 'danger'">{{ inTrash ? '还原草稿' : '删除草稿' }}</Button>
            <template #description>
                {{ inTrash ? '草稿将回到编辑列表。' : '移入后可以还原。按 Esc 或点击气泡外部可关闭。' }}
            </template>
        </Popconfirm>
        <p role="status" class="text-sm font-bold text-brutal-muted-foreground">{{ inTrash ? '已移入回收站' : '草稿已保存' }}</p>
    </div>
</template>
