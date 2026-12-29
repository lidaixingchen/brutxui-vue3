import { elementAttributes, elementLabelAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        CopyToClipboard: {
            props: {
                ...elementLabelAttributes,
                title: elementAttributes.title,
                onClick: elementAttributes.onClick,
                text: { zh: '激活按钮时写入剪贴板的文本。更换文本会清空当前反馈，旧写入的结果也会被忽略。', en: 'The text to copy. Changing it clears the current feedback and ignores results from earlier writes.' },
                duration: { zh: '成功或失败反馈的显示时长，单位为毫秒，最短为 100 毫秒。', en: 'How long success or failure feedback remains visible, in milliseconds, with a minimum of 100 ms.' },
                disabled: { zh: '禁用复制操作。浏览器缺少剪贴板写入能力时，按钮也会自动禁用。', en: 'Disables copying. The button also disables itself when the browser cannot write to the clipboard.' },
                variant: { zh: '设置复制按钮的默认、主色或描边视觉样式。', en: 'Sets the copy button to the default, primary, or outline visual style.' },
                size: { zh: '设置复制按钮的尺寸预设。', en: 'Sets the preset size of the copy button.' },
                class: { zh: '追加到复制按钮容器的自定义 CSS 类。', en: 'Custom CSS classes added to the copy button container.' },
                iconSize: { zh: '设置复制及状态图标的尺寸。', en: 'Sets the size of the copy and status icons.' },
            },
            slots: {
                default: { zh: '自定义复制按钮内容。copied 和 failed 分别表示最近一次发起的复制成功或失败，二者互斥。', en: 'Customizes the copy button content. copied and failed reflect the mutually exclusive outcomes of the most recently started copy.' },
            },
        },
    },
} satisfies ApiContent

export default content
