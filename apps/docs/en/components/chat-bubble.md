---
title: ChatBubble
description: Chat message bubble component supporting sent/received/system message variants with avatar, name, and timestamp display.
translated: true
---

# ChatBubble

Use `ChatBubble` for one message and `ChatContainer` for a conversation with time groups. Retrying a message in the demo only changes local state.

## Demo

<ComponentPreview>
  <ChatBubbleDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="chat-bubble" />

## Usage

Give each message a stable, unique `id`. Change `status` to update the delivery result. Line breaks in the message are preserved.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, ChatBubble, type ChatMessage } from 'brutx-ui-vue'

const delivered = ref(false)
const reply = computed<ChatMessage>(() => ({
    id: 'order',
    variant: 'sent',
    name: 'Me',
    content: 'Ivory, please.\nLet’s print two copies first.',
    timestamp: '14:02',
    status: delivered.value ? 'delivered' : 'failed',
}))
</script>

<template>
    <div class="flex min-w-0 flex-col gap-3">
        <ChatBubble :message="{ id: 'proof', variant: 'system', content: 'Proof 2 uploaded' }" />
        <ChatBubble :message="{ id: 'paper', name: 'Lin', content: 'Which paper should we use?', timestamp: '14:01' }" />
        <ChatBubble :message="reply" />
        <Button type="button" size="sm" class="self-end" @click="delivered = !delivered">
            {{ delivered ? 'Reset chat' : 'Retry send' }}
        </Button>
    </div>
</template>
```

### Color Variants

`color` applies to outgoing messages only. `default` and `primary` share a background and use different shadow colors.

```vue
<script setup lang="ts">
import { ChatBubble } from 'brutx-ui-vue'

const colors = ['default', 'primary', 'accent'] as const
</script>

<template>
    <div class="flex min-w-0 flex-col gap-3">
        <ChatBubble v-for="color in colors" :key="color" :color="color" :show-avatar="false"
            :message="{ id: color, variant: 'sent', content: color }" />
    </div>
</template>
```

## Variants

### Message Roles

| Role | Position | Appearance |
|---|---|---|
| `received` | Inline start | Page background with a hard shadow |
| `sent` | Inline end | Configurable color and delivery status |
| `system` | Center | Dashed border, small italic text and a centered timestamp |

Start and end follow the writing direction. System messages have fixed padding and `text-xs` text. They hide avatars, names and delivery status.

### Colors

| Color | Background | Shadow |
|---|---|---|
| `default` | `brutal-primary` | `shadow-brutal` |
| `primary` | `brutal-primary` | `shadow-brutal-primary` |
| `accent` | `brutal-accent` | `shadow-brutal` |

## Sizes

The `size` prop controls bubble padding, text size, and avatar dimensions simultaneously.

| Size | Bubble Padding | Text Size | Avatar Size |
|------|-----------|----------|----------|
| `sm` | `px-3 py-1.5` | `text-xs` | `w-6 h-6` |
| `default` | `px-4 py-2.5` | `text-sm` | `w-8 h-8` |
| `lg` | `px-5 py-3.5` | `text-base` | `w-10 h-10` |

```vue
<script setup lang="ts">
import { ChatBubble } from 'brutx-ui-vue'

const sizes = ['sm', 'default', 'lg'] as const
</script>

<template>
    <div class="flex min-w-0 flex-col gap-3">
        <ChatBubble v-for="size in sizes" :key="size" :size="size"
            :message="{ id: size, name: 'Lin', content: size }" />
    </div>
</template>
```

## Sub-components

### ChatContainer

With `group-by-time` enabled, valid timestamps are sorted in ascending order. Entries with missing times or display text such as “Just now” stay in place. Here the two dated messages are nine minutes apart, so the default five-minute interval creates two groups.

```vue
<script setup lang="ts">
import { ChatContainer, type ChatMessage } from 'brutx-ui-vue'

const messages: ChatMessage[] = [
    { id: 'order', name: 'Lin', content: 'Printing the proof.', timestamp: new Date('2025-06-01T14:01:00') },
    { id: 'upload', variant: 'system', content: 'Proof uploaded' },
    { id: 'reply', variant: 'sent', name: 'Me', content: 'Ready to print.', timestamp: new Date('2025-06-01T14:10:00'), status: 'read' },
]
</script>

<template>
    <ChatContainer :messages="messages" group-by-time />
</template>
```

## Data Types

### ChatMessage

```ts
interface ChatMessage {
    id: string                        // Unique message identifier (required)
    content: string                   // Message text content (required)
    variant?: 'sent' | 'received' | 'system'  // Message variant, defaults to 'received'
    avatar?: string                   // Avatar image URL; falls back to initials on load failure
    name?: string                     // Sender name, used for display and initial generation
    timestamp?: string | Date         // Timestamp; strings are displayed directly, Date objects are formatted via dateFormat or toLocaleString
    status?: MessageStatus            // Message status, only effective for variant="sent"
}
```

### MessageStatus

```ts
type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed'
```

| Status | Indicator |
|---|---|
| `sending` | Spinner that stays still with reduced motion |
| `sent` | Single check |
| `delivered` | Double check |
| `read` | Double check on a primary background |
| `failed` | Warning icon with a failure label |

Only outgoing messages show status. Set `:show-status="false"` to hide both the icon and the failure label.

## API Reference

<span id="chatbubble-1"></span>
<span id="chatcontainer-1"></span>

<ComponentApi name="chat-bubble" />

String timestamps are shown as supplied. Use `dateFormat` to format valid `Date` values. Invalid dates are hidden. Groups follow local calendar dates. Within a day, a new group starts when the gap between consecutive valid timestamps exceeds `groupInterval` minutes.

## Accessibility

- `ChatContainer` provides a named `role="log"`. Keep existing message IDs when appending or prepending entries so Vue can reuse their nodes.
- Avatars are decorative. Supply the sender’s name in `name`. Each delivery status has a localized accessible name.
