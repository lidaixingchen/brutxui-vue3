import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        ChatBubble: {
            props: {
                message: { zh: '要展示的聊天消息对象，包含 id、content、角色、时间戳以及可选头像和状态信息。', en: 'The chat message to display, including its id, content, role, timestamp, and optional avatar and status data.' },
                color: { zh: '设置 sent 角色气泡的配色；received 和 system 角色不受此属性影响。', en: 'Sets the color of sent-role bubbles; received and system roles are unaffected.' },
                size: { zh: '同步调整气泡内边距、文字和头像尺寸。系统消息使用固定的内边距与小号文字。', en: 'Adjusts bubble padding, text size and avatar size. System messages keep fixed padding and small text.' },
                showAvatar: { zh: '控制头像区域的显示；system 角色始终不显示头像。', en: 'Controls the avatar area; system-role messages never display an avatar.' },
                showStatus: { zh: '显示发出消息的状态图标，发送失败时同时显示文字提示。', en: 'Shows status icons on outgoing messages, with a text label for failed sends.' },
                showTimestamp: { zh: '控制消息时间戳的显示。', en: 'Controls whether the message timestamp is displayed.' },
                dateFormat: { zh: '格式化有效的 Date，默认使用 Date.toLocaleString。字符串原样显示，失效的日期对象会隐藏。', en: 'Formats a valid Date using Date.toLocaleString by default. Strings appear as provided. Invalid dates are hidden.' },
                class: { zh: '追加到消息气泡根元素的自定义 CSS 类。', en: 'Custom CSS classes added to the message bubble root element.' },
            },
            slots: {
                default: { zh: '替换消息主体内容；未提供时显示 message.content。', en: 'Replaces the message body; message.content is shown when omitted.' },
            },
        },
        ChatContainer: {
            props: {
                messages: { zh: '按顺序展示的聊天消息数组。', en: 'The ordered array of chat messages to display.' },
                groupByTime: {
                    zh: '启用按真实日历日期和时间间隔对消息分组，并显示日期或时刻分隔标签。',
                    en: 'Groups messages by calendar date and time interval and displays date or time separators.',
                    notes: {
                        'zh-CN': [
                            '按有效时间升序排列。时间缺失或无法解析的消息保留原位，分组时跳过它们继续计算时间间隔。',
                            '按本地年月日区分日期。同一天内，两个相邻有效时间的间隔超过 groupInterval 分钟时另起一组。',
                        ],
                        en: [
                            'Messages with valid timestamps appear in chronological order. Messages with missing or unparseable timestamps stay in place and are skipped when measuring gaps.',
                            'Groups follow local calendar dates. Within a day, a gap longer than groupInterval minutes between consecutive valid timestamps starts a new group.',
                        ],
                    },
                },
                groupInterval: { zh: '同一天内相邻有效时间归入同组的最大间隔，最短为 1 分钟。', en: 'Maximum gap in minutes between consecutive valid times in the same group. The minimum is 1 minute.' },
                showAvatar: { zh: '控制各条消息头像区域的显示。', en: 'Controls whether message avatar areas are displayed.' },
                showStatus: { zh: '同步显示发出消息的状态图标和失败提示。', en: 'Shows status icons and failure labels on outgoing messages.' },
                showTimestamp: { zh: '控制各条消息时间戳的显示。', en: 'Controls whether message timestamps are displayed.' },
                dateFormat: { zh: '格式化有效的 Date 消息时间及分组标签，默认使用本地日期时间。字符串消息时间原样显示，今天和昨天的日期标签使用语言包。', en: 'Formats valid Date values and group labels, using local date and time formats by default. String timestamps appear verbatim. Today and yesterday use localized labels.' },
                class: { zh: '追加到聊天容器根元素的自定义 CSS 类。', en: 'Custom CSS classes added to the chat container root element.' },
            },
        },
    },
} satisfies ApiContent

export default content
