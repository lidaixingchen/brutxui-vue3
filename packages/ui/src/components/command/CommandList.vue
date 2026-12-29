<script setup lang="ts">
import { computed, ref, shallowRef, watch, type HTMLAttributes, type ObjectDirective } from 'vue'
import { ListboxContent, injectListboxRootContext, useId, type ListboxContentProps } from 'reka-ui'
import type { ClassValue } from 'clsx'
import type { FieldNameAttributes } from '@/lib/field-attributes'
import { observePointerPosition } from '@/lib/pointer-position'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { injectCommandRootContext } from './command-context'

/**
 * 命令列表容器，基于 reka-ui 的 ListboxContent 构建。
 *
 * 依赖 ListboxRoot 提供的上下文（由 `<Command>` 包裹）：脱离 Command 单独使用时，
 * reka-ui 会在运行时抛出明确的注入错误。支持透传 `as` / `asChild` 自定义渲染元素。
 */
interface CommandListProps extends ListboxContentProps, /* @vue-ignore */ FieldNameAttributes, /* @vue-ignore */ Pick<HTMLAttributes, 'aria-busy'> {
    id?: string
    class?: ClassValue
}

const props = defineProps<CommandListProps>()
const { t } = useLocale()
const command = injectCommandRootContext()
const listbox = injectListboxRootContext()
const list = shallowRef<HTMLElement>()
const listId = ref<string>()
const fallbackId = useId(undefined, 'brutx-command-list')

// as 与 asChild 都可能替换列表根元素，按最终渲染节点同步键盘导航和搜索框关联。
function trackList(element: HTMLElement) {
    list.value = element
    listId.value = element.id
}

const vListViewport: ObjectDirective<HTMLElement> = {
    mounted: trackList,
    updated: trackList,
    beforeUnmount() {
        list.value = undefined
        listId.value = undefined
    },
}

watch(listId, (id, _, onCleanup) => {
    if (!id) return
    command.listIds.value.add(id)
    onCleanup(() => command.listIds.value.delete(id))
})

watch(list, (viewport, _, onCleanup) => {
    if (!viewport) return
    onCleanup(observePointerPosition(viewport.ownerDocument))
    onCleanup(command.observeList(viewport, listbox))
})

// 剥离 class 后把其余 props（as / asChild 等）委派给 ListboxContent，
// 避免它们退化为根元素上的普通 DOM 属性
const delegatedProps = computed(() => {
    const { class: _, ...rest } = props
    return {
        ...rest,
        id: props.id?.trim() || fallbackId,
        'aria-label': t('command.listLabel'),
        'data-slot': 'command-list',
    } satisfies NativeElementAttributes
})

const classes = computed(() =>
    cn(
        'max-h-80 overflow-x-hidden overflow-y-auto scroll-py-1',
        'p-2 @max-3xs/command:px-1',
        props.class
    )
)
</script>

<template>
    <ListboxContent v-list-viewport v-bind="delegatedProps" :class="classes">
        <slot />
    </ListboxContent>
</template>
