<script setup lang="ts">
import { ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'

const starred = ref(false)
</script>

<template>
    <div class="grid min-w-0 justify-items-start gap-2">
        <Popconfirm
            :title="starred ? 'Unstar this project?' : 'Star this project?'"
            @confirm="starred = !starred"
        >
            <Button type="button" variant="outline">{{ starred ? 'Unstar project' : 'Star project' }}</Button>
        </Popconfirm>
        <p role="status" class="text-sm font-bold text-brutal-muted-foreground">{{ starred ? 'Starred' : 'Not starred' }}</p>
    </div>
</template>
