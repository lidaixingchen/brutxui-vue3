import { labelledContentAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Separator: {
            props: {
                ...labelledContentAttributes,
                variant: { zh: '选择分隔线的颜色样式。', en: 'Selects the separator color style.' },
                size: { zh: '控制分隔线的粗细预设。', en: 'Controls the preset thickness of the separator line.' },
                orientation: { zh: '选择水平或垂直方向，文字居中排列在线段之间。', en: 'Sets the line direction. The label stays centered between the two segments.' },
                decorative: { zh: '装饰线保留可见文字。设为 false 时提供分隔线角色和方向，默认使用插槽文字命名。', en: 'Decorative lines retain visible text. Set to false for a semantic separator named by its label by default.' },
                class: { zh: '追加到原生分隔线或文字分隔线的线段元素。', en: 'CSS classes added to the native separator or to the text-separator line segments.' },
            },
            slots: {
                default: { zh: '两段线之间的简短标签。内容为空时显示一条连续线。', en: 'A short label between two segments. Empty content produces one continuous line.' },
            },
        },
    },
} satisfies ApiContent

export default content
