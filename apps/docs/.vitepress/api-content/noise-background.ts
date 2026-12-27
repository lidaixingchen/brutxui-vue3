import { textElementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        NoiseBackground: {
            props: {
                ...textElementAttributes,
                type: { zh: '选择 SVG `feTurbulence` 的 `fractalNoise` 分形噪声或 `turbulence` 湍流算法。', en: 'Selects the SVG `feTurbulence` algorithm: `fractalNoise` or `turbulence`.' },
                frequency: { zh: '噪点基础频率，最小为 0。启用动画时围绕此值变化。', en: 'Base frequency, with a minimum of zero. Animated textures vary around this value.' },
                octaves: { zh: 'SVG 纹理的细节层数，取整数部分且至少为 1。', en: 'Number of SVG noise octaves, truncated to a whole number with a minimum of one.' },
                opacity: { zh: '纹理不透明度，范围为 0 到 1。完全透明时暂停动画。', en: 'Texture opacity from 0 to 1. A fully transparent texture pauses animation.' },
                animated: { zh: '让纹理周期性变化。移出视口、切到后台或系统偏好减少动态效果时保留静态纹理。', en: 'Animates the texture while visible. Offscreen, in background tabs, or with reduced motion, the texture stays still.' },
                animationDuration: { zh: '动画周期秒数；非正值不会启动动画。', en: 'The animation cycle duration in seconds; non-positive values prevent animation from starting.' },
                animationRange: { zh: '频率变化的振幅，取绝对值且最大为基础频率。设为 0 时纹理保持静止。', en: 'Absolute amplitude, capped at the base frequency. A value of zero keeps the texture still.' },
                rounded: { zh: '纹理跟随容器圆角，插槽内容和焦点环可伸出边缘。', en: 'The texture follows the corner radius. Slot content and focus rings can extend past the edges.' },
                class: { zh: '追加到背景根容器的 CSS 类。', en: 'CSS classes added to the background root container.' },
            },
            slots: { default: { zh: '显示在噪点 SVG 图层上方的背景内容。', en: 'Background content rendered above the noise SVG layer.' } },
        },
    },
} satisfies ApiContent

export default content
