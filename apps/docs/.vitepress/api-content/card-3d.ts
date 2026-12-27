import { cardActionAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Card3D: {
            props: {
                ...cardActionAttributes,
                maxRotation: { zh: '限制指针移动产生的最大 3D 偏转角度，单位为度。', en: 'Limits the maximum 3D tilt produced by pointer movement, in degrees.' },
                perspective: { zh: '设置 3D 透视深度，单位为像素；数值越小透视效果越强。', en: 'Sets the 3D perspective depth in pixels; smaller values produce stronger perspective.' },
                scale: { zh: '悬停时的目标缩放比例。可用空间较小时，组件按卡面和阴影的投影范围缩小比例。', en: 'Target scale on hover. The card scales down as needed to fit the projected face and shadow.' },
                shadowOffset: { zh: '控制随指针移动的投影最大偏移距离，单位为像素。', en: 'Controls the maximum pointer-driven shadow offset in pixels.' },
                shadow: { zh: '设置默认、大或超大投影样式。', en: 'Sets the default, large, or extra-large shadow treatment.' },
                variant: { zh: '设置卡片背景的默认、主色、强调色或柔和色变体。', en: 'Sets the card background to the default, primary, accent, or muted variant.' },
                disabled: { zh: '停用偏转和卡片主操作。插槽内的控件保持各自的状态。', en: 'Disables tilt and the primary action. Controls in the slot retain their own state.' },
                clickable: { zh: '启用按钮式点击交互、键盘激活和 click 事件。', en: 'Enables button-like click interaction, keyboard activation, and the click event.' },
                ariaLabel: { zh: '指定主操作的名称。内容含其他控件时，默认优先读取标题。', en: 'Names the primary action. When the card contains controls, its heading is the preferred fallback.' },
                class: { zh: '追加到卡片根元素的自定义 CSS 类。', en: 'Custom CSS classes added to the card root element.' },
            },
            events: {
                click: { zh: '可点击且未禁用时，在指针点击或 Enter、Space 键激活后发出对应事件对象。', en: 'Emits the corresponding event object after a pointer click or Enter/Space activation when clickable and enabled.' },
            },
            slots: {
                default: { zh: '渲染卡片主体内容，可组合任意自定义内容。', en: 'Renders the card body and can contain arbitrary custom content.' },
            },
        },
    },
} satisfies ApiContent

export default content
