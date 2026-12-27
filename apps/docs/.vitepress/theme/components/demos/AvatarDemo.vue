<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { Avatar, AvatarFallback, AvatarImage, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const logo = withBase('/favicon.svg')
const showLogo = ref(true)
const sizes = ['sm', 'default', 'lg', 'xl'] as const
const variants = ['default', 'primary', 'secondary', 'accent'] as const
const people = computed(() => [
    { name: text('林青', 'Lin Qing'), initials: text('林青', 'LQ'), presence: 'online', label: text('在线', 'Online') },
    { name: text('江禾', 'Jiang He'), initials: text('江禾', 'JH'), presence: 'offline', label: text('离线', 'Offline') },
    { name: text('陆遥', 'Lu Yao'), initials: text('陆遥', 'LY'), presence: 'busy', label: text('忙碌', 'Busy') },
] as const)
</script>

<template>
    <div class="w-full min-w-0 space-y-6 wrap-anywhere [--brutal-radius:--spacing(2)]">
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('图像与回退文字', 'Image and fallback') }}</h3>
            <div class="flex flex-wrap items-center gap-4">
                <Avatar size="xl" variant="accent" shape="rounded">
                    <AvatarImage v-if="showLogo" :src="logo" alt="BrutxUI" />
                    <AvatarFallback>BX</AvatarFallback>
                </Avatar>
                <Button type="button" variant="outline" size="sm" @click="showLogo = !showLogo">
                    {{ showLogo ? text('移除图片', 'Remove image') : text('恢复图片', 'Restore image') }}
                </Button>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('尺寸', 'Sizes') }}</h3>
            <div class="flex flex-wrap items-end gap-4">
                <div v-for="size in sizes" :key="size" class="grid justify-items-center gap-2">
                    <Avatar :size="size">
                        <AvatarFallback>{{ text('林青', 'LQ') }}</AvatarFallback>
                    </Avatar>
                    <span class="font-mono text-xs font-bold">{{ size }}</span>
                </div>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('配色与形状', 'Colors and shapes') }}</h3>
            <div class="flex flex-wrap items-start gap-4">
                <div v-for="variant in variants" :key="variant" class="grid justify-items-center gap-2">
                    <Avatar :variant="variant" size="lg" :shape="variant === 'secondary' || variant === 'accent' ? 'rounded' : 'square'">
                        <AvatarFallback>{{ text('陆遥', 'LY') }}</AvatarFallback>
                    </Avatar>
                    <span class="font-mono text-xs font-bold">{{ variant }}</span>
                </div>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('状态与工牌吊孔', 'Presence and lanyards') }}</h3>
            <ul class="flex flex-wrap gap-5">
                <li v-for="person in people" :key="person.presence" class="flex min-w-0 items-center gap-3">
                    <Avatar lanyard size="lg" :status="person.presence">
                        <AvatarFallback aria-hidden="true">{{ person.initials }}</AvatarFallback>
                    </Avatar>
                    <span class="grid min-w-0 gap-1 text-sm font-bold">
                        {{ person.name }}
                        <span class="text-xs text-brutal-muted-foreground" aria-hidden="true">{{ person.label }}</span>
                    </span>
                </li>
            </ul>
        </div>
    </div>
</template>
