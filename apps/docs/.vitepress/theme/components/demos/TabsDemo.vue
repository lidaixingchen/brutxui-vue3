<script setup lang="ts">
import { useI18n } from '@/theme/lib/i18n'
import { Tabs, TabsList, TabsTrigger, TabsContent } from 'brutx-ui-vue'
import type { TabItem } from 'brutx-ui-vue'

const { text } = useI18n()

const arrayTabs: TabItem[] = [
    { label: text('概览', 'Overview'), value: 'overview' },
    { label: text('分析', 'Analytics'), value: 'analytics' },
    { label: text('设置', 'Settings'), value: 'settings' },
]
</script>

<template>
    <div class="@container/tab-demo w-full min-w-0 max-w-md space-y-8 wrap-anywhere">
        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('水平布局（默认）', 'Horizontal tabs') }}</p>
            <Tabs default-value="account">
                <TabsList>
                    <TabsTrigger value="account">{{ text('账户', 'Account') }}</TabsTrigger>
                    <TabsTrigger value="password">{{ text('密码', 'Password') }}</TabsTrigger>
                </TabsList>
                <TabsContent value="account" surface="panel">
                    <p class="text-sm font-medium">
                        {{ text('在此修改您的账户信息。完成后请点击保存。', 'Profile details and contact preferences.') }}
                    </p>
                </TabsContent>
                <TabsContent value="password" surface="panel">
                    <p class="text-sm font-medium">
                        {{ text('在此修改您的密码。保存后将自动退出登录。', 'Password and sign-in options.') }}
                    </p>
                </TabsContent>
            </Tabs>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('垂直布局', 'Vertical tabs') }}</p>
            <Tabs default-value="general" orientation="vertical" class="flex flex-col gap-4 @sm/tab-demo:flex-row">
                <TabsList class="w-fit min-w-0 max-w-full shrink-0">
                    <TabsTrigger value="general">{{ text('通用', 'General') }}</TabsTrigger>
                    <TabsTrigger value="security">{{ text('安全', 'Security') }}</TabsTrigger>
                    <TabsTrigger value="notifications">{{ text('通知', 'Alerts') }}</TabsTrigger>
                </TabsList>
                <div class="min-w-0 @sm/tab-demo:flex-1">
                    <TabsContent value="general" surface="panel" class="p-4">
                        <p class="text-sm font-medium">
                            {{ text('通用设置选项，包括语言、主题等基础配置。', 'Language and theme preferences.') }}
                        </p>
                    </TabsContent>
                    <TabsContent value="security" surface="panel" class="p-4">
                        <p class="text-sm font-medium">
                            {{ text('安全设置选项，包括密码、两步验证等。', 'Password and two-step verification.') }}
                        </p>
                    </TabsContent>
                    <TabsContent value="notifications" surface="panel" class="p-4">
                        <p class="text-sm font-medium">
                            {{ text('通知设置选项，包括邮件、推送等提醒方式。', 'Email and push notifications.') }}
                        </p>
                    </TabsContent>
                </div>
            </Tabs>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('数据驱动模式（tabs prop）', 'Tabs from data') }}</p>
            <Tabs :tabs="arrayTabs" default-value="overview" />
        </div>
    </div>
</template>
