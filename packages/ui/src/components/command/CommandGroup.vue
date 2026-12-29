<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { ListboxGroup, useId } from 'reka-ui'
import type { ClassValue } from 'clsx'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { injectCommandRootContext, provideCommandGroupContext } from './command-context'

interface CommandGroupProps {
    title?: string
    class?: ClassValue
}

const props = defineProps<CommandGroupProps>()

const rootContext = injectCommandRootContext()
const id = useId(undefined, 'brutx-command-group')
const headingId = `${id}-heading`

const isRender = computed(() => {
    if (!rootContext.filterSearch.value) return true
    return rootContext.filterState.value.groups.has(id)
})

const groupAttrs = computed(() => ({
    id,
    'aria-labelledby': props.title ? headingId : undefined,
    'data-slot': 'command-group',
    'data-command-group': isRender.value ? 'visible' : 'filtered',
    role: 'group',
} satisfies NativeElementAttributes))

const classes = computed(() =>
    cn(
        'overflow-hidden p-1 @max-3xs/command:px-0',
        props.class
    )
)

const headingClasses = computed(() =>
    cn(
        'px-3 py-2 text-xs font-black uppercase tracking-wider wrap-anywhere @max-3xs/command:px-1',
        'text-brutal-muted-foreground'
    )
)

provideCommandGroupContext({ id })

// 分组在 setup 阶段同步注册：父级 Command 的 provide 先于子级 setup 执行，allGroups 已就绪，
// 使首次渲染（含预置搜索词）即可基于已注册分组求值，消除 onMounted 晚于首渲造成的闪烁/水合不一致。
rootContext.allGroups.value.set(id, new Set())

// 分组保持 v-show 而非 v-if：分组隐藏时仍需渲染插槽，让子项 CommandItem 保持挂载并完成注册，
// 否则组级卸载会连带卸载条目、清空注册，过滤循环将永远无法再命中该分组（死锁）。
onBeforeUnmount(() => {
    rootContext.allGroups.value.delete(id)
})
</script>

<template>
    <ListboxGroup v-show="isRender" v-bind="groupAttrs" :class="classes">
        <div v-if="title" :id="headingId" :class="headingClasses" v-bind="{ 'data-slot': 'command-group-heading' }" aria-hidden="true">
            {{ title }}
        </div>
        <slot />
    </ListboxGroup>
</template>
