import { textElementAttributes } from '../api-native-attributes'
import type { ApiContent } from '../api-types'

const content = {
    complete: true,
    members: {
        TypewriterText: {
            props: {
                ...textElementAttributes,
                text: { zh: '逐字显示的完整文本内容。', en: 'The full text to reveal one character at a time.' },
                speed: { zh: '相邻完整字符的间隔毫秒数。非正值或非有限值直接显示全文。', en: 'Milliseconds between graphemes. Non-positive or non-finite values show the full text immediately.' },
                delay: { zh: '首次开始打字前的等待毫秒数。循环间隔至少保留一个字符的时间。', en: 'Milliseconds to wait before typing. Each repeat waits at least one character interval.' },
                loop: { zh: '在文本显示完成后持续循环播放。', en: 'Repeats the typing animation after the text is fully displayed.' },
                paused: { zh: '暂停打字和光标闪烁，恢复时从当前字继续。', en: 'Pauses typing and cursor blinking. Resume from the current character.' },
                cursor: { zh: '在等待与打字时显示光标。系统偏好减少动态效果时立即显示完整文本。', en: 'Shows the cursor while waiting and typing. Reduced motion shows the whole text immediately.' },
                size: { zh: '设置打字文本的字号预设。', en: 'Sets the preset font size for the typed text.' },
                weight: { zh: '设置打字文本的字重。', en: 'Sets the font weight of the typed text.' },
                class: { zh: '追加到打字文本根元素的自定义 CSS 类。', en: 'Custom CSS classes added to the typed text root element.' },
            },
            events: {
                complete: { zh: '一轮文本显示完成时发出；循环模式下每轮完成都会触发。', en: 'Emits when one text pass completes; it fires after every pass in loop mode.' },
                start: { zh: '每轮打字动画开始时发出。', en: 'Emits when each typing pass begins.' },
            },
        },
    },
} satisfies ApiContent

export default content
