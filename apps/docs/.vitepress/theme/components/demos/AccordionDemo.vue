<script setup lang="ts">
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const introduction = {
    value: 'intro',
    title: text('什么是 BrutxUI？', 'What is BrutxUI?'),
    body: text('一套面向 Vue 3 与 Tailwind CSS 的组件库，采用高对比度边框、硬阴影和鲜明色彩。', 'A component library for Vue 3 and Tailwind CSS with bold borders, hard shadows and vivid colors.'),
}
const keyboard = {
    value: 'keyboard',
    title: text('如何用键盘操作？', 'How do I use the keyboard?'),
    body: text('按上下方向键移动焦点，按回车或空格展开、收起当前面板。', 'Use the Up and Down arrows to move between headers. Press Enter or Space to toggle a panel.'),
}
const position = {
    value: 'position',
    title: text('展开时如何保持阅读位置？', 'What stays in place?'),
    body: text('展开面板时，标题与边框保持对齐。箭头和内容区域反馈当前状态。', 'The header stays aligned with the border. The arrow and content indicate whether the panel is open.'),
}
const hover = {
    value: 'hover',
    title: text('悬停时会发生什么？', 'What changes on hover?'),
    body: text('阴影变深，内容区轻微高亮，标题与边框保持对齐。', 'The shadow grows and the content gets a subtle highlight. The header stays aligned with the border.'),
}
const groups = [
    { label: text('默认', 'Default'), variant: 'default', items: [introduction, keyboard, position] },
    { label: text('扁平', 'Flat'), variant: 'flat', items: [introduction, keyboard] },
    { label: text('幽灵', 'Ghost'), variant: 'ghost', items: [introduction, keyboard] },
    { label: text('交互', 'Interactive'), variant: 'interactive', items: [hover, position] },
] as const
</script>

<template>
    <div class="w-full min-w-0 max-w-lg space-y-8 wrap-anywhere">
        <section v-for="group in groups" :key="group.variant" :aria-label="group.label" class="space-y-2">
            <p class="text-sm font-black">{{ group.label }}</p>
            <Accordion type="single" :default-value="group.items[0].value" collapsible>
                <AccordionItem v-for="item in group.items" :key="item.value" :value="item.value" :variant="group.variant">
                    <AccordionTrigger>{{ item.title }}</AccordionTrigger>
                    <AccordionContent>{{ item.body }}</AccordionContent>
                </AccordionItem>
            </Accordion>
        </section>
    </div>
</template>
