---
title: ChatBubble 聊天气泡
description: 聊天消息气泡组件，支持发送方/接收方/系统消息三种变体，附带头像、姓名、时间戳展示。
---

# <span class="chat-bubble-title__part">ChatBubble</span> <span class="chat-bubble-title__part" lang="zh-CN">聊天气泡</span>

用 `ChatBubble` 展示一条消息，用 `ChatContainer` 按时间组织整段对话。预览里的重新发送仅更新本地状态。

## 预览

<ComponentPreview>
  <ChatBubbleDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="chat-bubble" />

## 用法

为每条消息指定稳定且唯一的 `id`。更新 `status` 就能切换发送结果，正文中的换行会保留。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, ChatBubble, type ChatMessage } from 'brutx-ui-vue'

const delivered = ref(false)
const reply = computed<ChatMessage>(() => ({
    id: 'order',
    variant: 'sent',
    name: '我',
    content: '用米白色的。\n先印两张看看。',
    timestamp: '14:02',
    status: delivered.value ? 'delivered' : 'failed',
}))
</script>

<template>
    <div class="flex min-w-0 flex-col gap-3">
        <ChatBubble :message="{ id: 'proof', variant: 'system', content: '第二版校样已上传' }" />
        <ChatBubble :message="{ id: 'paper', name: '小林', content: '这张海报用哪种纸？', timestamp: '14:01' }" />
        <ChatBubble :message="reply" />
        <Button type="button" size="sm" class="self-end" @click="delivered = !delivered">
            {{ delivered ? '重置对话' : '重新发送' }}
        </Button>
    </div>
</template>
```

### 颜色变体

`color` 只影响 `sent` 消息。`default` 和 `primary` 的背景相同，阴影颜色不同。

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

## 变体

### 消息角色

| 角色 | 位置 | 样式 |
|---|---|---|
| `received` | 行首 | 页面底色和硬阴影 |
| `sent` | 行尾 | 可选配色和发送状态 |
| `system` | 居中 | 虚线边框、斜体小字和居中时间 |

行首和行尾会跟随书写方向切换。系统消息使用固定内边距和 `text-xs`，隐藏头像、姓名和发送状态。

### 颜色

| 配色 | 背景 | 阴影 |
|---|---|---|
| `default` | `brutal-primary` | `shadow-brutal` |
| `primary` | `brutal-primary` | `shadow-brutal-primary` |
| `accent` | `brutal-accent` | `shadow-brutal` |

## 尺寸

`size` 属性同时控制气泡的内边距、文字大小以及头像尺寸。

| 尺寸 | 气泡内边距 | 文字大小 | 头像尺寸 |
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
            :message="{ id: size, name: '小林', content: size }" />
    </div>
</template>
```

## 子组件

### ChatContainer 聊天容器

开启 `group-by-time` 后，有效时间按升序排列。缺失时间或只写了“刚刚”的消息保留原位。下面两条带时间的消息相隔 9 分钟，超过默认的 5 分钟，因此分成两组。

```vue
<script setup lang="ts">
import { ChatContainer, type ChatMessage } from 'brutx-ui-vue'

const messages: ChatMessage[] = [
    { id: 'order', name: '小林', content: '正在打样。', timestamp: new Date('2025-06-01T14:01:00') },
    { id: 'upload', variant: 'system', content: '校样已上传' },
    { id: 'reply', variant: 'sent', name: '我', content: '可以开印了。', timestamp: new Date('2025-06-01T14:10:00'), status: 'read' },
]
</script>

<template>
    <ChatContainer :messages="messages" group-by-time />
</template>
```

## 数据类型

### ChatMessage

```ts
interface ChatMessage {
    id: string                        // 消息唯一标识（必填）
    content: string                   // 消息文本内容（必填）
    variant?: 'sent' | 'received' | 'system'  // 消息变体，默认 'received'
    avatar?: string                   // 头像图片 URL，加载失败时回退为首字母缩写
    name?: string                     // 发送者姓名，用于显示名称和生成首字母缩写
    timestamp?: string | Date         // 时间戳，字符串直接展示，Date 对象按 dateFormat 或 toLocaleString 格式化
    status?: MessageStatus            // 消息状态，仅对 variant="sent" 有效
}
```

### MessageStatus

```ts
type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed'
```

| 状态 | 提示 |
|---|---|
| `sending` | 加载图标，在减少动态效果时保持静止 |
| `sent` | 单勾 |
| `delivered` | 双勾 |
| `read` | 主色背景上的双勾 |
| `failed` | 警告图标和失败文字 |

状态只用于 `sent` 消息。设置 `:show-status="false"` 会同时隐藏图标和失败文字。

## API 参考

<span id="chatbubble"></span>
<span id="chatcontainer"></span>
<span id="插槽"></span>

<ComponentApi name="chat-bubble" />

消息中的字符串时间原样显示。传入有效的 `Date` 可以用 `dateFormat` 自定义时间格式，无效日期对象会隐藏。分组按本地日历日划分，同一天内相邻有效时间之差超过 `groupInterval` 分钟才另起一组。

## 可访问性

- `ChatContainer` 使用带名称的 `role="log"`。历史消息沿用原有 `id`，便于追加或前插时复用原来的节点。
- 头像作装饰。用 `name` 提供可读的发送者姓名。每个发送状态都有本地化名称。
