import { textElementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Label: {
            props: {
                ...textElementAttributes,
                variant: { zh: '设置标签的语义颜色变体。', en: 'Sets the semantic color variant of the label.' },
                size: { zh: '设置标签文字和间距尺寸。', en: 'Sets the label text and spacing size.' },
                required: { zh: '在标签文字后显示必填星号装饰；需同时在表单控件上声明 required 语义。', en: 'Shows a decorative required asterisk after the label text; declare required semantics on the form control as well.' },
                disabled: { zh: '呈现禁用状态样式并设置 aria-disabled；不会自动禁用关联的表单控件。', en: 'Applies disabled-state styling and sets aria-disabled; it does not disable the associated form control.' },
                for: { zh: '设置原生 label 的 for 属性，以关联具有相同 ID 的表单控件。', en: 'Sets the native label for attribute to associate it with a form control that has the same ID.' },
                class: { zh: '追加到 label 根元素的 CSS 类。', en: 'CSS classes added to the label root element.' },
            },
            slots: { default: { zh: '标签显示的文本、表单字段名或其他内联内容。', en: 'The displayed label text, field name, or other inline content.' } },
        },
    },
} satisfies ApiContent

export default content
