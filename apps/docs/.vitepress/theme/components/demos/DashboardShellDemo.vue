<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, DashboardShell } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
type PageKey = 'dashboard' | 'analytics' | 'settings'
const activePage = ref<PageKey>('dashboard')
const signedOut = ref(false)
const pages = computed<Record<PageKey, { title: string, content: string }>>(() => ({
    dashboard: { title: text('仪表盘', 'Dashboard'), content: text('欢迎回来，这里是你的工作概览。', 'Welcome back. Here is your workspace overview.') },
    analytics: { title: text('数据分析', 'Analytics'), content: text('查看最近的活动和统计数据。', 'Review recent activity and usage.') },
    settings: { title: text('设置', 'Settings'), content: text('管理账户设置和偏好。', 'Manage your account preferences.') },
}))
</script>

<template>
    <DashboardShell class="min-w-0 wrap-anywhere" :user-email="signedOut ? undefined : 'user@example.com'" @sign-out="signedOut = true">
        <template #sidebar="{ close }">
            <Button
                v-for="(page, key) in pages"
                :key="key"
                type="button"
                :variant="activePage === key ? 'primary' : 'ghost'"
                class="h-auto w-full justify-start whitespace-normal px-2 py-1.5 text-start text-sm"
                :aria-current="activePage === key ? 'page' : undefined"
                @click="activePage = key; close()"
            >
                {{ page.title }}
            </Button>
            <div role="status" class="text-sm font-bold">
                <template v-if="signedOut">
                    <p class="my-2">{{ text('已模拟退出。', 'Demo signed out.') }}</p>
                    <Button type="button" size="sm" variant="outline" @click="signedOut = false">
                        {{ text('恢复演示', 'Reset demo') }}
                    </Button>
                </template>
            </div>
        </template>
        <template #header>
            <span class="min-w-0 font-bold">{{ pages[activePage].title }}</span>
        </template>
        <div class="p-4">
            <h3 class="mb-4 text-xl font-black">{{ pages[activePage].title }}</h3>
            <p class="text-brutal-muted-foreground">{{ pages[activePage].content }}</p>
        </div>
    </DashboardShell>
</template>
