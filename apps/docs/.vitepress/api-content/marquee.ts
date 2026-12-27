import { textElementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        Marquee: {
            props: {
                ...textElementAttributes,
                direction: { zh: '设置循环滚动方向，left 向左、right 向右。', en: 'Sets the loop direction: left moves left and right moves right.' },
                speed: { zh: '设置一次循环动画的持续秒数，数值越小滚动越快；有效时长不会低于 0.1 秒。', en: 'Sets the duration of one animation cycle in seconds. Smaller values move faster, and the effective duration is at least 0.1 seconds.' },
                paused: { zh: '在当前位置暂停两条轨道，解除暂停后接续播放。可配合外部按钮控制。', en: 'Pauses both tracks in place and resumes from the same position. Use with an external control.' },
                pauseOnHover: { zh: '启用后，指针悬停在跑马灯上时暂停循环动画。', en: 'Pauses the looping animation while the pointer hovers over the marquee when enabled.' },
                fade: { zh: '启用容器左右边缘的淡出遮罩效果。', en: 'Enables fade masks at the left and right edges of the container.' },
                variant: { zh: '设置跑马灯容器的背景色与文字颜色变体。', en: 'Sets the marquee container background and text color variant.' },
                size: { zh: '设置内容文字大小与容器内边距级别。', en: 'Sets the scale for the content text size and container padding.' },
                class: { zh: '追加到跑马灯外层容器的 CSS 类。', en: 'Additional CSS classes applied to the outer marquee container.' },
            },
            slots: {
                default: { zh: '文字与图片循环滚动。包含链接、表单控件、媒体、画布或自定义元素时静态换行，只显示原件。', en: 'Text and images loop. Content with links, form controls, media, canvas or custom elements wraps in a single stationary track.' },
            },
        },
    },
} satisfies ApiContent

export default content
