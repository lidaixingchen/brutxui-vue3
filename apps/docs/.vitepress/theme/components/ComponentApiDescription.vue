<script setup lang="ts">
import { defineComponent, h } from 'vue'
import { parseApiDescription } from '../../api-description'

interface Props {
    text: string
}

const props = defineProps<Props>()

function renderDescription() {
    return parseApiDescription(props.text).map(part => {
        if (part.kind === 'link') {
            const external = /^https?:\/\//i.test(part.href)
            return h('a', {
                href: part.href,
                ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
                class: 'font-bold underline underline-offset-2 text-brutal-fg',
            }, part.text)
        }
        if (part.kind === 'code') {
            return h('code', { class: 'px-1 py-0.5 font-mono text-brutal-fg bg-brutal-muted border border-brutal' }, part.text)
        }
        return part.text
    })
}

defineOptions({
    inheritAttrs: false,
})

const DescriptionContent = defineComponent({
    name: 'ComponentApiDescriptionContent',
    setup: () => renderDescription,
})
</script>

<template>
    <span class="component-api-description whitespace-pre-line break-words leading-relaxed">
        <DescriptionContent />
    </span>
</template>
