import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        CodeBlock: {
            props: {
                code: { zh: '必填的原始代码文本，用于内置语法高亮、行号和复制操作。', en: 'The required raw source text used for built-in highlighting, line numbers, and copying.' },
                language: { zh: '设置语法高亮语言和顶栏徽章；未指定时按 plaintext 处理，支持的语言及别名见页面语言列表。', en: 'Sets the syntax-highlighting language and header badge. It defaults to plaintext; see the page language list for supported languages and aliases.' },
                filename: { zh: '在代码块顶栏显示文件名或路径。', en: 'Displays a file name or path in the code block header.' },
                showLineNumbers: { zh: '在代码左侧显示与 code 文本行数对应的行号。', en: 'Displays line numbers beside the lines in the code text.' },
                maxLines: { zh: '预览的行数上限，取正整数。省略或传入其他值时显示全部代码。超出上限时可展开或收起。', en: 'The maximum number of lines to preview. Use a positive integer. An omitted or invalid limit shows the full source.' },
                class: { zh: '追加到代码卡片根容器的 CSS 类。', en: 'Additional CSS classes applied to the code card root container.' },
            },
            slots: {
                default: { zh: '自定义高亮。插槽参数 code 是当前可见源码，复制操作始终使用完整原文。', en: 'Custom highlighting. The code slot prop contains the visible source. Copy always uses the complete original text.' },
            },
        },
    },
} satisfies ApiContent

export default content
