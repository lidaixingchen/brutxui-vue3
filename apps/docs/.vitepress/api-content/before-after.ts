import type { ApiContent } from '../api-types'
import { elementLabelAttributes } from '../api-native-attributes'

const content = {
    "complete": true,
    "members": {
        "BeforeAfter": {
            "props": {
                ...elementLabelAttributes,
                "ariaLabel": {
                    "zh": "为滑块提供名称，默认使用本地化的对比滑块名称。",
                    "en": "Names the slider. Defaults to the localized comparison slider label."
                },
                "ariaLabelledby": {
                    "zh": "引用为滑块命名的外部元素 ID，优先于 ariaLabel。",
                    "en": "References the element IDs that name the slider. Takes precedence over ariaLabel."
                },
                "ariaDescribedby": {
                    "zh": "引用为滑块补充说明的元素 ID，多个 ID 用空格分隔。",
                    "en": "Space-separated IDs of elements that describe the slider."
                },
                "before": {
                    "zh": "对比底层的 before 图片 URL。",
                    "en": "The URL of the underlying before image."
                },
                "after": {
                    "zh": "对比上层的 after 图片 URL。",
                    "en": "The URL of the overlaid after image."
                },
                "beforeAlt": {
                    "zh": "底层 before 图片的替代文本；未设置时使用本地化默认值。",
                    "en": "Alternative text for the underlying before image. Uses a localized value when omitted.",
                    "fallback": {
                        "zh-CN": "之前",
                        "en": "Before"
                    }
                },
                "afterAlt": {
                    "zh": "上层 after 图片的替代文本；未设置时使用本地化默认值。",
                    "en": "Alternative text for the overlaid after image. Uses a localized value when omitted.",
                    "fallback": {
                        "zh-CN": "之后",
                        "en": "After"
                    }
                },
                "modelValue": {
                    "zh": "当前分割位置百分比，支持 v-model；写入和交互值都会限制在 0 到 100。",
                    "en": "The current divider position as a percentage, available through v-model. Assigned and interactive values are clamped to 0–100."
                },
                "defaultValue": {
                    "zh": "非受控模式的初始分割位置百分比；仅初始化时读取，默认 50。",
                    "en": "The initial divider percentage in uncontrolled mode. It is read only during initialization and defaults to 50."
                },
                "disabled": {
                    "zh": "锁定当前分割位置，显示锁形手柄，停用键盘和拖动操作。",
                    "en": "Locks the divider, shows a padlock and disables keyboard and pointer interaction."
                },
                "orientation": {
                    "zh": "horizontal 从左向右移动，vertical 从上向下移动。两种模式均从 0 到 100，方向与页面文字方向相互独立。",
                    "en": "Horizontal travels left to right and vertical travels top to bottom. Both run from 0 to 100 regardless of text direction."
                },
                "class": {
                    "zh": "追加到对比容器根元素的自定义 CSS 类。",
                    "en": "Custom CSS classes appended to the comparison container root."
                },
                "iconSize": {
                    "zh": "设置分割手柄图标尺寸。",
                    "en": "Sets the divider handle icon size."
                }
            },
            "events": {
                "update:modelValue": {
                    "zh": "通过键盘或指针调整位置时发出 0 到 100 的新百分比。",
                    "en": "Emits the new percentage, clamped to 0–100, when slider interaction changes the position."
                }
            }
        }
    }
} satisfies ApiContent

export default content
