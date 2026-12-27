import { elementLabelAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const describe = (items: Record<string, [string, string]>) => Object.fromEntries(
    Object.entries(items).map(([name, [zh, en]]) => [name, { zh, en }]),
)

const content = {
    complete: true,
    members: {
        Carousel: {
            props: {
                ...elementLabelAttributes,
                ...describe({
                    ariaLabel: ['为轮播命名，便于区分页面中的多组内容。', 'Names the carousel to distinguish it from other groups on the page.'],
                    ariaLabelledby: ['引用用作名称的元素 ID，优先于 ariaLabel。', 'References the IDs of labeling elements and takes precedence over ariaLabel.'],
                    loop: ['内容足够时首尾循环。轨道无法循环时保留首尾边界。', 'Wraps at both ends when there is enough content. Otherwise, navigation stops at the track boundaries.'],
                    autoplay: ['有多个可停留位置时提供自动播放和暂停、继续、从头播放按钮。减少动态效果时暂停并隐藏播放按钮。', 'Enables autoplay and a pause, resume or restart button when the carousel has multiple positions. Reduced motion pauses autoplay and hides the button.'],
                    autoplayDelay: [
                        '自动切换幻灯片的间隔，单位为毫秒。仅大于 0 且不超过 2,147,483,647 的有限值允许自动播放。',
                        'The interval between automatic slide changes, in milliseconds. Autoplay requires a finite value greater than 0 and at most 2,147,483,647.',
                    ],
                    showArrows: ['有多个可停留位置时显示上一页和下一页按钮。', 'Shows previous and next buttons when there is more than one scroll position.'],
                    showDots: ['显示可点击的底部页点。使用缩略图或自动播放圆点时隐藏。', 'Shows interactive bottom dots. Thumbnails or autoplay dots take their place when enabled.'],
                    size: ['设置包含导航栏的画框高度。default 随内容增高，full 填满父级可用高度。', 'Sets frame height including navigation. The default grows with content and full fills available parent height.'],
                    thumbnails: ['配置缩略图导航的显示、位置、尺寸、间距和当前项高亮。窄栏自动使用底部单行导航。', 'Configures thumbnail navigation visibility, position, size, spacing, and current-item highlighting. Narrow containers place thumbnails below the frame in a single row.'],
                    autoplayIndicator: ['多页时配置播放指示器的类型、位置和悬停暂停行为。拖动时暂停，松手后重新计时。', 'Configures the indicator and hover behavior. Dragging pauses playback and releasing starts a fresh interval.'],
                    parallax: ['设置新滑入内容的入场缩放、淡入、时长和缓动函数。聚焦内容或启用减少动态效果时直接显示。', 'Sets the scale, fade, duration, and easing of newly visible content. Focusing it or requesting reduced motion shows it immediately.'],
                    class: ['追加到轮播根元素的 CSS 类。', 'CSS classes added to the carousel root element.'],
                }),
            },
            slots: describe({
                default: ['放置 CarouselItem 幻灯片组件。', 'Contains CarouselItem slide components.'],
                thumbnail: ['自定义整个缩略图列表。作用域提供当前页索引 index 和跳转函数 scrollTo。', 'Customizes the entire thumbnail list. The slot receives the selected page index and a scrollTo function.'],
            }),
            exposes: describe({
                scrollPrev: ['滚动到上一张幻灯片；循环模式下可从第一张回到最后一张。', 'Scrolls to the previous slide; in loop mode it wraps from the first slide to the last.'],
                scrollNext: ['滚动到下一张幻灯片；循环模式下可从最后一张回到第一张。', 'Scrolls to the next slide; in loop mode it wraps from the last slide to the first.'],
                scrollTo: ['跳到指定的滚动位置，索引从零开始。', 'Jumps to the requested scroll position by zero-based index.'],
                selectedIndex: ['当前滚动位置的索引，从零开始，只读。', 'Read-only, zero-based index of the current scroll position.'],
                canScrollPrev: ['当前轨道能否向上一页滚动。初始化前和所有内容均可见时为 false。', 'Whether the track can move back. False before initialization or when everything fits.'],
                canScrollNext: ['当前轨道能否向下一页滚动。初始化前和所有内容均可见时为 false。', 'Whether the track can move forward. False before initialization or when everything fits.'],
                startAutoplay: ['开始自动播放；减少动态效果偏好仍会阻止播放。', 'Starts autoplay; a reduced-motion preference still prevents playback.'],
                stopAutoplay: ['停止自动播放。', 'Stops autoplay.'],
            }),
        },
        CarouselItem: {
            props: {
                ...elementLabelAttributes,
                ...describe({
                    ariaLabel: ['为幻灯片命名，默认朗读它在整组中的位置。', 'Names the slide. Defaults to its position in the set.'],
                    ariaLabelledby: ['引用用作名称的元素 ID，优先于 ariaLabel。', 'References the IDs of labeling elements and takes precedence over ariaLabel.'],
                    class: ['追加到单张幻灯片容器的 CSS 类。', 'CSS classes added to the individual slide container.'],
                    ariaHidden: ['设为 true 会将此项移出键盘和辅助技术的浏览顺序。轮播自动处理视口外的幻灯片。', 'Set to true to exclude this slide from keyboard and assistive technology navigation. The carousel does this automatically for offscreen slides.'],
                }),
            },
            slots: describe({ default: ['单张幻灯片中展示的自定义内容。', 'Custom content displayed inside the slide.'] }),
        },
    },
} satisfies ApiContent

export default content
