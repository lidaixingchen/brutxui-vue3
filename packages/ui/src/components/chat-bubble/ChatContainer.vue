<script setup lang="ts">
import { computed } from 'vue';
import { cn } from '@/lib/utils';
import { isSameCalendarDay, isValidDate } from '@/lib/date-value';
import ChatBubble from './ChatBubble.vue';
import type { ChatMessage } from './types';
import { useLocale } from '@/composables/useLocale';

const MS_PER_MINUTE = 60 * 1000;

const { t } = useLocale();

interface ChatRow {
    message: ChatMessage;
    label?: string;
}

interface ChatContainerProps {
    messages: ChatMessage[];
    groupByTime?: boolean;
    groupInterval?: number;
    showAvatar?: boolean;
    showStatus?: boolean;
    showTimestamp?: boolean;
    dateFormat?: (date: Date) => string;
    class?: string;
}

const props = withDefaults(defineProps<ChatContainerProps>(), {
    groupByTime: false,
    groupInterval: 5,
    showAvatar: true,
    showStatus: true,
    showTimestamp: true,
    dateFormat: undefined,
    class: undefined,
});

function getDateLabel(date: Date, today: Date, yesterday: Date): string {
    if (isSameCalendarDay(date, today)) return t('chatBubble.today');
    if (isSameCalendarDay(date, yesterday)) return t('chatBubble.yesterday');
    return props.dateFormat?.(date) ?? date.toLocaleDateString();
}

function getIntervalLabel(date: Date): string {
    return props.dateFormat?.(date) ?? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const messageRows = computed<ChatRow[]>(() => {
    if (!props.groupByTime) return props.messages.map(message => ({ message }));

    // 仅带有效时间的消息参与排序，展示用字符串和缺失时间的消息留在原位置。
    const entries = props.messages.map(message => {
        const { timestamp } = message;
        const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
        return isValidDate(date) ? { message, date } : null;
    });
    const dated = entries.filter(entry => entry !== null).sort((a, b) => a.date.getTime() - b.date.getTime());
    const intervalMs = Math.max(props.groupInterval, 1) * MS_PER_MINUTE;
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    let cursor = 0;
    let previous: Date | undefined;
    return entries.map((entry, index) => {
        if (!entry) return { message: props.messages[index] };

        const { message, date } = dated[cursor++];
        let label: string | undefined;
        if (!previous || !isSameCalendarDay(date, previous)) {
            label = getDateLabel(date, today, yesterday);
        } else if (date.getTime() - previous.getTime() > intervalMs) {
            label = getIntervalLabel(date);
        }
        previous = date;
        return { message, label };
    });
});

const containerClasses = computed(() =>
    cn('flex min-w-0 flex-col gap-4', props.class)
);
</script>

<template>
    <div :class="containerClasses" role="log" :aria-label="t('chatBubble.chatLog')">
        <template v-for="{ message, label } in messageRows" :key="message.id">
            <div v-if="label" class="flex items-center gap-2 my-2">
                <div class="flex-1 h-px bg-brutal-fg/20" />
                <span class="min-w-0 wrap-anywhere px-2 text-center text-xs font-bold text-brutal-muted-foreground">
                    {{ label }}
                </span>
                <div class="flex-1 h-px bg-brutal-fg/20" />
            </div>

            <ChatBubble
                :message="message"
                :show-avatar="showAvatar"
                :show-status="showStatus"
                :show-timestamp="showTimestamp"
                :date-format="dateFormat"
            />
        </template>
    </div>
</template>
