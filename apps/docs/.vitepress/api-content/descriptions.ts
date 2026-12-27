import type { ApiContent } from '../api-types'

const content = {
    "complete": true,
    "members": {
        "Descriptions": {
            "props": {
                "column": {
                    "zh": "每行最多排几列。可用宽度较小时自动减列，最后一行按跨度分配剩余空间。",
                    "en": "Maximum number of columns per row. Narrow containers fit fewer columns. Items share spare space in proportion to their spans."
                },
                "border": {
                    "zh": "为描述列表加上粗边框、分隔线、点阵标签和硬阴影。",
                    "en": "Adds an outer border, dividers, dotted labels and a solid offset shadow."
                },
                "direction": {
                    "zh": "选择标签和值的排列方式。横向排列在单项空间不足时自动改为上下排列。",
                    "en": "Arranges each label and value side by side or vertically. Horizontal pairs stack when the item becomes narrow."
                },
                "size": {
                    "zh": "设置描述项的字号，可选 sm、default 和 lg。",
                    "en": "Sets the item text size to sm, default or lg."
                },
                "title": {
                    "zh": "列表标题。标题插槽有内容时优先显示插槽。",
                    "en": "Heading for the list. A populated title slot takes precedence."
                },
                "class": {
                    "zh": "追加到描述列表最外层容器的自定义 CSS 类。",
                    "en": "Custom CSS classes appended to the outer descriptions container."
                }
            },
            "slots": {
                "title": {
                    "zh": "替换默认的 h3 标题。插槽为空时显示 title 属性提供的标题。",
                    "en": "Replaces the default h3 heading. An empty slot falls back to the title prop."
                },
                "stamp": {
                    "zh": "在带边框的列表上方靠行尾展示状态印章。空插槽不占空间。",
                    "en": "Places a status stamp above the entries, aligned to the inline end of a bordered list. An empty slot takes up no space."
                },
                "default": {
                    "zh": "放置 DescriptionsItem 描述项。",
                    "en": "Contains DescriptionsItem entries."
                }
            }
        },
        "DescriptionsItem": {
            "props": {
                "label": {
                    "zh": "描述项标签文本；可由 label 插槽替换。",
                    "en": "The description item label text; it can be replaced by the label slot."
                },
                "span": {
                    "zh": "描述项占用的逻辑列数，向下取整且至少为一列。所需宽度超出容器时独占一行。",
                    "en": "Number of columns occupied by the item, rounded down to at least one. An item wider than the container takes its own row."
                },
                "labelWidth": {
                    "zh": "横排时的标签首选宽度。数字按像素处理，字符串使用 CSS 宽度。至少保留一半宽度给值，堆叠时标签占满整行。",
                    "en": "Preferred label width for horizontal pairs, in pixels for numbers or as a CSS width for strings. Values retain at least half the row. Stacked labels use the full width."
                },
                "class": {
                    "zh": "追加到描述项布局容器的自定义 CSS 类。",
                    "en": "Custom CSS classes appended to the description item layout container."
                }
            },
            "slots": {
                "label": {
                    "zh": "替换 label prop 文本，提供自定义标签内容。",
                    "en": "Replaces the label prop text with custom label content."
                },
                "default": {
                    "zh": "呈现该描述项的值或说明内容。",
                    "en": "Renders the value or descriptive content for this item."
                }
            }
        }
    }
} satisfies ApiContent

export default content
