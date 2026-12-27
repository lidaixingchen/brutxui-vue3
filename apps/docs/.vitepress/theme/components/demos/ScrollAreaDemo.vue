<script setup lang="ts">
import { ScrollArea, ScrollBar } from 'brutx-ui-vue'
import { User, Bell, Mail, Star, Heart, Zap, Shield, Flame, Coffee, Rocket } from '@lucide/vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const ITEM_COUNT = 12
const TAG_COUNT = 20
const tagColors = ['primary', 'secondary', 'accent', 'info', 'success']
const notifications = [
    { icon: Bell, name: 'Alice Chen', action: text('赞了你的帖子', 'liked your post'), time: text('2 分钟前', '2 min ago'), accent: 'bg-brutal-primary', foreground: 'text-brutal-primary-foreground' },
    { icon: Mail, name: 'Bob Wang', action: text('给你发了消息', 'sent you a message'), time: text('5 分钟前', '5 min ago'), accent: 'bg-brutal-secondary', foreground: 'text-brutal-secondary-foreground' },
    { icon: Star, name: 'Carol Li', action: text('收藏了你的仓库', 'starred your project'), time: text('12 分钟前', '12 min ago'), accent: 'bg-brutal-accent', foreground: 'text-brutal-accent-foreground' },
    { icon: Heart, name: 'David Liu', action: text('关注了你', 'followed you'), time: text('30 分钟前', '30 min ago'), accent: 'bg-brutal-destructive', foreground: 'text-brutal-destructive-foreground' },
    { icon: Zap, name: 'Eva Zhang', action: text('提到了你', 'mentioned you'), time: text('1 小时前', '1 hour ago'), accent: 'bg-brutal-info', foreground: 'text-brutal-info-foreground' },
    { icon: Shield, name: 'Frank Wu', action: text('批准了你的 PR', 'approved your PR'), time: text('2 小时前', '2 hours ago'), accent: 'bg-brutal-success', foreground: 'text-brutal-success-foreground' },
    { icon: Flame, name: 'Grace He', action: text('评论了议题', 'commented on an issue'), time: text('3 小时前', '3 hours ago'), accent: 'bg-brutal-primary', foreground: 'text-brutal-primary-foreground' },
    { icon: Coffee, name: 'Henry Xu', action: text('邀请你加入团队', 'invited you to a team'), time: text('5 小时前', '5 hours ago'), accent: 'bg-brutal-secondary', foreground: 'text-brutal-secondary-foreground' },
    { icon: Rocket, name: 'Ivy Zhao', action: text('部署到生产环境', 'deployed to production'), time: text('8 小时前', '8 hours ago'), accent: 'bg-brutal-accent', foreground: 'text-brutal-accent-foreground' },
    { icon: User, name: 'Jack Sun', action: text('审查了你的代码', 'reviewed your code'), time: text('1 天前', '1 day ago'), accent: 'bg-brutal-info', foreground: 'text-brutal-info-foreground' },
]

const tags = Array.from({ length: TAG_COUNT }, (_, i) => [text('标签 ', 'Tag ') + (i + 1), tagColors[i % tagColors.length]] as const)
const variants = ['default', 'primary', 'accent'] as const
const sizes = ['sm', 'default', 'lg'] as const
</script>

<template>
    <div class="flex flex-col gap-6 w-full max-w-2xl">
        <div>
            <h3 class="text-sm font-black mb-2">{{ text('通知', 'Notifications') }}</h3>
            <ScrollArea :viewport-label="text('通知', 'Notifications')" class="h-72 w-full rounded-brutal border-3 border-brutal">
                <div class="space-y-1 p-2 wrap-anywhere">
                    <div
                        v-for="(item, i) in notifications"
                        :key="i"
                        class="flex items-start gap-2 rounded-brutal p-2 transition-colors hover:bg-brutal-muted"
                    >
                        <div :class="['h-8 w-8 shrink-0 flex items-center justify-center border-2 border-brutal', item.accent, item.foreground]">
                            <component :is="item.icon" class="h-4 w-4 stroke-[3]" aria-hidden="true" />
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-sm font-bold">
                                {{ item.name }}
                                <span class="font-medium text-brutal-muted-foreground">{{ item.action }}</span>
                            </p>
                            <p class="text-xs text-brutal-muted-foreground">{{ item.time }}</p>
                        </div>
                    </div>
                </div>
            </ScrollArea>
        </div>

        <div>
            <h3 class="text-sm font-black mb-2">{{ text('标签', 'Tags') }}</h3>
            <ScrollArea :viewport-label="text('标签', 'Tags')" class="w-full rounded-brutal border-3 border-brutal">
                <div class="flex gap-2 p-4">
                    <span
                        v-for="([label, variant], i) in tags"
                        :key="i"
                        :class="[
                            'inline-flex items-center px-3 py-1.5 text-xs font-black border-2 border-brutal whitespace-nowrap',
                            variant === 'primary' && 'bg-brutal-primary text-brutal-primary-foreground',
                            variant === 'secondary' && 'bg-brutal-secondary text-brutal-secondary-foreground',
                            variant === 'accent' && 'bg-brutal-accent text-brutal-accent-foreground',
                            variant === 'info' && 'bg-brutal-info text-brutal-info-foreground',
                            variant === 'success' && 'bg-brutal-success text-brutal-success-foreground',
                        ]"
                    >
                        {{ label }}
                    </span>
                </div>
                <ScrollBar orientation="horizontal" />
            </ScrollArea>
        </div>

        <div>
            <h3 class="text-sm font-black mb-2">{{ text('变体', 'Variants') }}</h3>
            <div class="flex flex-wrap gap-4">
                <div v-for="variant in variants" :key="variant" class="min-w-0 max-w-full space-y-2">
                    <p class="text-xs font-bold">{{ variant }}</p>
                    <ScrollArea :variant="variant" :viewport-label="text('滚动条变体 ', 'Scrollbar variant ') + variant" class="h-48 w-40 max-w-full rounded-brutal border-3 border-brutal">
                        <div class="space-y-2 p-3">
                            <div v-for="n in ITEM_COUNT" :key="n" class="text-xs font-medium">{{ text('项目', 'Item') }} {{ n }}</div>
                        </div>
                    </ScrollArea>
                </div>
            </div>
        </div>
        <div>
            <h3 class="mb-2 text-sm font-black">{{ text('尺寸', 'Sizes') }}</h3>
            <div class="flex flex-wrap gap-4">
                <div v-for="size in sizes" :key="size" class="min-w-0 max-w-full space-y-2">
                    <p class="text-xs font-bold">{{ size }}</p>
                    <ScrollArea :size="size" :viewport-label="text('滚动条尺寸 ', 'Scrollbar size ') + size" class="h-48 w-40 max-w-full rounded-brutal border-3 border-brutal">
                        <div class="space-y-2 p-3">
                            <div v-for="n in ITEM_COUNT" :key="n" class="text-xs font-medium">{{ text('项目', 'Item') }} {{ n }}</div>
                        </div>
                    </ScrollArea>
                </div>
            </div>
        </div>
    </div>
</template>
