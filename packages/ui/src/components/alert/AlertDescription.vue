<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, useId } from 'vue'
import { cn } from '@/lib/utils'
import { alertDescriptionIdsKey } from './alert-context'

interface AlertDescriptionProps {
    /** 描述文本的 DOM id；未传入时自动生成，供 Alert 根节点通过 aria-describedby 关联 */
    id?: string
    class?: string
}

const props = defineProps<AlertDescriptionProps>()

const generatedId = `alert-description-${useId()}`
const resolvedId = computed(() => props.id ?? generatedId)

// 客户端挂载后登记，服务端与客户端首次渲染从同一描述集合起始。
const descriptionIds = inject(alertDescriptionIdsKey, null)
onMounted(() => { descriptionIds?.add(resolvedId) })
onBeforeUnmount(() => { descriptionIds?.delete(resolvedId) })

const classes = computed(() =>
    cn('break-words text-sm font-medium [&_p]:leading-relaxed', props.class)
)
</script>

<template>
    <div :id="resolvedId" :class="classes">
        <slot />
    </div>
</template>
