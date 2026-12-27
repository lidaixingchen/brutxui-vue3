import { labelledContentAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        BrutalShape: {
            props: {
                ...labelledContentAttributes,
                name: { zh: '图腾库中的图形名称，见正文图腾清单；未知名称会跳过 SVG 渲染并输出警告。', en: 'The shape name from the catalog in this guide. Unknown names skip SVG rendering and produce a warning.' },
                size: { zh: '设置正方形边长，数字按像素解释。默认随窄容器等比缩小。', en: 'Sets the square edge length in pixels or SVG units. The shape scales down in narrow containers.' },
                color: { zh: 'SVG 填充色；默认使用强调色语义令牌，随主题变化。', en: 'The SVG fill color. By default it uses the accent semantic token and follows the theme.' },
                stroke: { zh: 'SVG 描边色；默认使用前景色语义令牌。', en: 'The SVG stroke color, using the foreground semantic token by default.' },
                strokeWidth: { zh: '数值以 100 单位的原始视窗为基准。加粗时自动为数值、px 和小于 100% 的百分比描边预留空间。', en: 'Numbers use the original 100-unit coordinate system. The viewBox expands for thicker numeric, px, and percentage strokes below 100%.' },
                decorative: { zh: '默认对辅助技术隐藏。设为 false 时公开图像角色，请用 aria-label 或 aria-labelledby 指定含义。', en: 'Hidden from assistive technology by default. Set to false for an image and give it a name with aria-label or aria-labelledby.' },
                class: { zh: '合并到 SVG 根元素的自定义 CSS 类，可用于旋转或定位。', en: 'Custom CSS classes merged onto the SVG root, for example for rotation or positioning.' },
            },
        },
    },
} satisfies ApiContent

export default content
