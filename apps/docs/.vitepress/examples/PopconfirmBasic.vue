<script setup lang="ts">
import { ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'

const starred = ref(false)
</script>

<template>
    <div class="grid min-w-0 justify-items-start gap-2">
        <Popconfirm
            :title="starred ? '从收藏中移除此项目？' : '收藏这个项目？'"
            @confirm="starred = !starred"
        >
            <Button type="button" variant="outline">{{ starred ? '取消收藏' : '收藏项目' }}</Button>
        </Popconfirm>
        <p role="status" class="text-sm font-bold text-brutal-muted-foreground">{{ starred ? '已收藏' : '尚未收藏' }}</p>
    </div>
</template>
