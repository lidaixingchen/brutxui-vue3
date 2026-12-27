<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { Badge, Button } from 'brutx-ui-vue'
import { CheckCircle, AlertTriangle, Star } from '@lucide/vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const filters = computed(() => [
    { id: 'starred', title: text('已收藏', 'Starred') },
    { id: 'poster', title: text('海报', 'Posters') },
    { id: 'print', title: text('版画', 'Prints') },
])
const removed = ref<string[]>([])
const active = computed(() => filters.value.filter(filter => !removed.value.includes(filter.id)))
const group = useTemplateRef<HTMLElement>('group')
const sizes = ['sm', 'default', 'lg'] as const
const colors = ['default', 'primary', 'secondary', 'accent', 'danger', 'success', 'outline'] as const
const subtle = ['primary-subtle', 'secondary-subtle', 'accent-subtle', 'danger-subtle', 'success-subtle', 'info-subtle'] as const

async function restore() {
    removed.value = []
    await nextTick()
    group.value?.querySelector('button')?.focus()
}
</script>

<template>
    <div class="w-full min-w-0 space-y-6 wrap-anywhere">
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('移除筛选条件', 'Remove filters') }}</h3>
            <div ref="group" class="flex flex-wrap items-center gap-3">
                <Badge
                    v-for="filter in active"
                    :key="filter.id"
                    :variant="filter.id === 'starred' ? 'accent' : 'primary'"
                    closable
                    @close="removed.push(filter.id)"
                >
                    <template #icon>
                        <Star v-if="filter.id === 'starred'" class="size-3.5" aria-hidden="true" />
                    </template>
                    {{ filter.title }}
                </Badge>
                <span v-if="!active.length" role="status" class="text-sm font-bold">
                    {{ text('已清空筛选条件', 'All filters cleared') }}
                </span>
                <Button type="button" size="sm" variant="outline" :disabled="!removed.length" @click="restore">
                    {{ text('恢复全部', 'Restore all') }}
                </Button>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('状态与图标', 'Status and icons') }}</h3>
            <div class="flex flex-wrap items-center gap-3">
                <Badge variant="success" dot>{{ text('在线', 'Online') }}</Badge>
                <Badge variant="accent" pulse>{{ text('同步中', 'Syncing') }}</Badge>
                <Badge variant="success-subtle">
                    <template #icon><CheckCircle class="size-3.5" aria-hidden="true" /></template>
                    {{ text('已完成', 'Complete') }}
                </Badge>
                <Badge variant="danger-subtle">
                    <template #icon><AlertTriangle class="size-3.5" aria-hidden="true" /></template>
                    {{ text('需要检查', 'Review needed') }}
                </Badge>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('尺寸', 'Sizes') }}</h3>
            <div class="flex flex-wrap items-center gap-3">
                <Badge v-for="size in sizes" :key="size" :size="size" class="font-mono">{{ size }}</Badge>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('实色与轮廓', 'Solid and outline') }}</h3>
            <div class="flex flex-wrap items-center gap-3">
                <Badge v-for="color in colors" :key="color" :variant="color">{{ color }}</Badge>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('柔和底色', 'Subtle fills') }}</h3>
            <div class="flex flex-wrap items-center gap-3">
                <Badge v-for="color in subtle" :key="color" :variant="color">{{ color }}</Badge>
            </div>
        </div>
    </div>
</template>
