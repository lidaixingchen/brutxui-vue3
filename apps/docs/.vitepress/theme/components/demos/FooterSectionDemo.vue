<script setup lang="ts">
import { computed } from 'vue'
import { FooterSection, type FooterLinkGroup } from 'brutx-ui-vue'
import { useDocsHref } from '@/theme/lib/use-docs-href'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const href = useDocsHref()
const linkGroups = computed<FooterLinkGroup[]>(() => [
    {
        title: text('产品', 'Product'),
        links: [
            { label: text('组件库', 'Components'), href: href('components/index') },
            { label: text('命令行工具', 'CLI'), href: href('guide/cli') },
            { label: text('主题定制', 'Themes'), href: href('guide/theme') },
        ],
    },
    {
        title: text('使用指南', 'Guides'),
        links: [
            { label: text('快速入门', 'Getting started'), href: href('guide/getting-started') },
            { label: text('多语言', 'Localization'), href: href('guide/locale') },
            { label: text('实践建议', 'Best practices'), href: href('guide/best-practices') },
        ],
    },
    {
        title: text('支持', 'Support'),
        links: [
            { label: text('常见问题', 'FAQ'), href: href('guide/faq') },
            { label: text('贡献指南', 'Contributing'), href: href('guide/contributing') },
        ],
    },
    {
        title: text('维护', 'Maintenance'),
        links: [
            { label: text('迁移指南', 'Migration'), href: href('guide/migration') },
            { label: text('安全指南', 'Security'), href: href('guide/security') },
        ],
    },
])
</script>

<template>
    <FooterSection
        logo-text="BrutxUI"
        :description="text('面向 Vue 3 的新粗野主义组件库', 'Neo-brutalist components for Vue 3')"
        :link-groups="linkGroups"
    />
</template>
