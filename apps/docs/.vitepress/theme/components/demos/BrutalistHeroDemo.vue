<script setup lang="ts">
import { BrutalistHero } from 'brutx-ui-vue'
import { useDocsHref } from '@/theme/lib/use-docs-href'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const href = useDocsHref()

function navigate(page: string) {
    window.location.assign(href(page))
}
</script>

<template>
    <div class="min-w-0 w-full">
        <BrutalistHero
            :secondary-cta-text="text('浏览组件', 'Browse components')"
            @primary-cta="navigate('guide/getting-started')"
            @secondary-cta="navigate('components/index')"
        />
    </div>
</template>
