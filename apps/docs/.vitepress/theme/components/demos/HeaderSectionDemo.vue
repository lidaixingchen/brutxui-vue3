<script setup lang="ts">
import { computed, ref } from 'vue'
import { HeaderSection, type NavItem } from 'brutx-ui-vue'
import { useDocsHref } from '@/theme/lib/use-docs-href'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const href = useDocsHref()
const guideVisible = ref(false)
const navItems = computed<NavItem[]>(() => [
    { label: text('首页', 'Home'), href: href('index') },
    { label: text('组件', 'Components'), href: href('components/index') },
    { label: text('主题', 'Themes'), href: href('guide/theme') },
    { label: text('常见问题', 'FAQ'), href: href('guide/faq') },
])
</script>

<template>
    <div class="w-full min-w-0 space-y-3 wrap-anywhere">
        <HeaderSection
            logo-text="BrutxUI"
            :nav-items="navItems"
            :cta-text="guideVisible ? text('收起指南', 'Hide guide') : text('开始使用', 'Get started')"
            @cta-click="guideVisible = !guideVisible"
        />
        <p role="status" class="text-sm font-bold">
            <a v-if="guideVisible" :href="href('guide/getting-started')" class="underline underline-offset-4">
                {{ text('打开快速入门指南', 'Open the getting started guide') }}
            </a>
        </p>
    </div>
</template>
