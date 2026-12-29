import { textElementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const describe = (items: Record<string, [string, string]>) => Object.fromEntries(
    Object.entries(items).map(([name, [zh, en]]) => [name, { zh, en }]),
)

const content = {
    complete: true,
    members: {
        Avatar: {
            props: describe({
                variant: ['设置头像回退内容的颜色变体。', 'Sets the color variant used by the avatar fallback content.'],
                size: ['头像方框尺寸。状态标识和吊孔会在方框外侧预留空间。', 'Size of the avatar face. The frame reserves extra space for a status marker and lanyard.'],
                shape: ['设置头像容器为方形或圆角形状。', 'Sets the avatar container to a square or rounded shape.'],
                status: ['在头像下方的行末侧显示带图形的状态标识。none 隐藏标识。', 'Shows a status symbol at the lower inline end. Use none to hide it.'],
                lanyard: ['在顶部显示装饰性吊孔，辅助技术会跳过它。', 'Adds a decorative lanyard hole at the top. Assistive technology skips it.'],
                class: ['追加到头像根容器的 CSS 类。', 'CSS classes added to the avatar root container.'],
            }),
            slots: describe({ default: ['组合 AvatarImage 与 AvatarFallback 子组件。', 'Composes the AvatarImage and AvatarFallback subcomponents.'] }),
        },
        AvatarFallback: {
            props: {
                ...textElementAttributes,
                ...describe({
                    delayMs: ['回退内容出现前的等待毫秒数。省略或设为零时立即显示，更改延迟会重新计时。', 'Milliseconds to wait before showing the fallback. Omit it or set it to zero for immediate display. Changing the delay restarts the timer.'],
                    class: ['追加到回退内容根元素的 CSS 类。', 'CSS classes added to the fallback content root.'],
                    asChild: ['将根元素语义和属性合并到唯一的默认插槽子元素上；启用时 as 不生效。', 'Merges the root element’s semantics and attributes into the single default-slot child; when enabled, as is ignored.'],
                    as: ['指定根节点渲染成的 HTML 标签或 Vue 组件；asChild 优先。', 'Specifies the HTML tag or Vue component rendered as the root; asChild takes precedence.'],
                }),
            },
            slots: describe({ default: ['图片不可用时显示的文字、图标或其他回退内容。', 'Text, an icon, or other fallback content shown when the image is unavailable.'] }),
        },
        AvatarImage: {
            props: describe({
                src: ['头像图片地址。清空地址或移除图片时，头像恢复显示回退内容。', 'Image URL. Clearing the URL or removing the image restores the fallback.'],
                alt: ['图片的替代文本；默认空字符串将图片作为装饰内容处理。', 'Alternative text for the image; the default empty string treats it as decorative content.'],
                class: ['追加到头像图片元素的 CSS 类。', 'CSS classes added to the avatar image element.'],
            }),
        },
    },
} satisfies ApiContent

export default content
