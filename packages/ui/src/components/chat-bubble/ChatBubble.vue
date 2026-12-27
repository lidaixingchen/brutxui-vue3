<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue';
import { queryContainerGrid } from '@/lib/container-classes';
import { type VariantProps } from 'class-variance-authority';
import { Check, CheckCheck, AlertCircle, Loader2 } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { isValidDate } from '@/lib/date-value';
import { avatarInitialsVariants } from '@/lib/avatar-initials-variants';
import { splitGraphemes } from '@/lib/graphemes';
import { useLocale } from '@/composables/useLocale';
import { chatBubbleVariants, chatAvatarVariants, chatContentVariants, chatRowVariants } from './chat-bubble-variants';
import type { ChatMessage, MessageStatus } from './types';

type ChatBubbleCvaProps = VariantProps<typeof chatBubbleVariants>;

interface ChatBubbleProps {
    message: ChatMessage;
    /** sent 气泡的配色；**仅对 `variant='sent'` 生效**，received/system 传此值会被静默忽略 */
    color?: NonNullable<ChatBubbleCvaProps['color']>;
    size?: NonNullable<ChatBubbleCvaProps['size']>;
    showAvatar?: boolean;
    showStatus?: boolean;
    showTimestamp?: boolean;
    dateFormat?: (date: Date) => string;
    class?: string;
}

const props = withDefaults(defineProps<ChatBubbleProps>(), {
    color: 'default',
    size: 'default',
    showAvatar: true,
    showStatus: true,
    showTimestamp: true,
    dateFormat: undefined,
    class: undefined,
});

const { t } = useLocale();
const isSent = computed(() => props.message.variant === 'sent');
const isSystem = computed(() => props.message.variant === 'system');

const hasAvatar = computed(() => props.showAvatar && !isSystem.value);
const wrapperClass = computed(() => chatRowVariants({
    avatar: hasAvatar.value ? (isSent.value ? 'end' : 'start') : 'none',
}));

const bubbleClass = computed(() =>
    cn(
        chatBubbleVariants({
            variant: props.message.variant ?? 'received',
            color: props.color,
            size: props.size,
        }),
        props.class
    )
);

const avatarClass = computed(() => cn(
    chatAvatarVariants({ size: props.size }),
    'row-start-1 self-start',
    isSent.value ? 'col-start-2' : 'col-start-1',
));

const contentWrapperClass = computed(() => chatContentVariants({
    variant: props.message.variant ?? 'received',
    header: hasAvatar.value && Boolean(props.message.name),
}));

const INITIALS_LENGTH = 2;
const initials = computed(() => {
    const name = props.message.name?.trim().toUpperCase();
    if (!name) return '?';
    const words = name.split(/\s+/, INITIALS_LENGTH);
    return words.length > 1
        ? words.map(word => splitGraphemes(word)[0]).join('')
        : splitGraphemes(name).slice(0, INITIALS_LENGTH).join('');
});

const initialsClass = computed(() =>
    avatarInitialsVariants({ emoji: /\p{Emoji_Presentation}|\uFE0F/u.test(initials.value) })
);

const formattedTimestamp = computed(() => {
    const { timestamp } = props.message;
    if (typeof timestamp === 'string') return timestamp;
    if (!isValidDate(timestamp)) return '';
    return props.dateFormat?.(timestamp) ?? timestamp.toLocaleString();
});

// 同时监听 message 引用与 avatar 字符串：父组件整体替换 message 对象（如服务端重发同 URL 头像）
// 而 avatar 值不变时，也要重置错误态，避免头像占位符无法恢复为正常图片。
const avatarError = ref(false);
watch(
    () => [props.message, props.message.avatar],
    () => {
        avatarError.value = false;
    }
);

const STATUS_META: Record<MessageStatus, { icon: Component; className: string }> = {
    sending: { icon: Loader2, className: 'text-brutal-fg animate-spin motion-reduce:animate-none' },
    sent: { icon: Check, className: 'text-brutal-fg' },
    delivered: { icon: CheckCheck, className: 'text-brutal-fg' },
    read: { icon: CheckCheck, className: 'bg-brutal-primary text-brutal-primary-foreground forced-colors:outline' },
    failed: { icon: AlertCircle, className: 'bg-brutal-status-error text-brutal-status-error-foreground' },
};

const statusIcon = computed(() => (props.message.status ? STATUS_META[props.message.status]?.icon ?? null : null));
const statusLabel = computed(() => props.message.status && t(`chatBubble.${props.message.status}`));
const statusClass = computed(() => (props.message.status ? STATUS_META[props.message.status]?.className ?? '' : ''));
const statusIconClass = computed(() => cn('size-5 shrink-0 rounded-brutal p-0.5', statusClass.value));
</script>

<template>
    <div :class="queryContainerGrid">
        <div :class="wrapperClass">
            <div
                v-if="hasAvatar"
                :class="avatarClass"
                :title="message.name"
                aria-hidden="true"
            >
                <img
                    v-if="message.avatar && !avatarError"
                    :src="message.avatar"
                    alt=""
                    class="w-full h-full object-cover rounded-brutal"
                    @error="avatarError = true"
                >
                <span v-else :class="initialsClass">{{ initials }}</span>
            </div>

            <div :class="contentWrapperClass">
                <span v-if="message.name && !isSystem" class="max-w-full wrap-anywhere px-1 text-xs font-bold text-brutal-muted-foreground">
                    {{ message.name }}
                </span>
                <div :class="bubbleClass">
                    <slot>{{ message.content }}</slot>
                </div>
                <div
                    v-if="(showTimestamp && formattedTimestamp) || (showStatus && isSent && statusIcon)"
                    class="flex max-w-full flex-wrap items-center gap-1 px-1"
                >
                    <span v-if="showTimestamp && formattedTimestamp" class="min-w-0 wrap-anywhere text-xs font-medium text-brutal-fg">
                        {{ formattedTimestamp }}
                    </span>
                    <span v-if="showStatus && isSent && statusIcon" class="inline-flex min-w-0 items-center gap-1">
                        <component :is="statusIcon" :class="statusIconClass" :aria-label="statusLabel" role="img" />
                        <span v-if="message.status === 'failed'" aria-hidden="true" class="wrap-anywhere text-xs font-bold text-brutal-fg">
                            {{ statusLabel }}
                        </span>
                    </span>
                </div>
            </div>
        </div>
    </div>
</template>
