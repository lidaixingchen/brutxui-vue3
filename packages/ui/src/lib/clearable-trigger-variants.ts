import type { NativeElementAttributes } from './native-element-attributes'
import { FOCUS_RING_CLASSES } from './utils'

// 清除按钮与内容一起换行，预留区域的几何尺寸需在同一帧就位。
export const clearableTriggerTransition = 'transition-[translate,box-shadow,background-color,border-color,color,opacity] duration-150 motion-reduce:transition-none'

// 为选中值、清除动作与展开图标留出空间，窄栏优先压缩两侧内边距。
export const selectionTriggerInsets = 'px-[clamp(--spacing(0.5),50%_-_--spacing(12),var(--selection-padding,--spacing(4)))]'
export const selectionClearSlotAttrs = {
    'data-clear-slot': '',
    class: 'ms-auto size-6 shrink-0',
    'aria-hidden': true,
} satisfies NativeElementAttributes

// 带前置图标的触发器跨整行，清除按钮作为同级控件独占一列。
const controlBaseClasses = 'relative grid w-full min-w-0 items-center gap-x-1'
export const clearableIconControlClasses = `${controlBaseClasses} grid-cols-[auto_minmax(0,1fr)_[clear]_auto_[indicator]_auto]`
export const clearableTriggerClasses = 'col-span-full row-start-1 grid w-full min-w-0 grid-cols-subgrid content-center items-center'
export const clearableIndicatorClasses = 'col-start-[indicator] row-start-1'
export const clearableTextClasses = 'min-w-0 flex-1 truncate text-start'
export const clearableButtonClasses = [
    'relative col-start-[clear] row-start-1 inline-flex size-6 items-center justify-center place-self-center',
    'rounded-brutal text-brutal-fg hover:bg-brutal-muted',
    FOCUS_RING_CLASSES,
].join(' ')
