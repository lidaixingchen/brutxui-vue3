import { cva } from 'class-variance-authority'
import { FOCUS_RING_CLASSES } from '@/lib/utils'
import { brutalHoverLift, brutalHoverLiftSm, brutalPress, brutalPressTarget } from '@/lib/brutal-interaction-variants'

export const overlayVariants = cva([
    'fixed inset-0 z-dialog bg-brutal-overlay',
    'data-[state=open]:animate-in data-[state=closed]:animate-out',
    'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
    // forceMount 下关闭态遮罩仍保持挂载播放退出动画，需禁用指针事件避免拦截整页交互
    'data-[state=closed]:pointer-events-none',
])

export const sectionHeaderVariants = cva([
    'flex flex-col space-y-2 pb-4 border-b-3 border-brutal',
])

export const sectionFooterVariants = cva([
    'flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-end pt-4 border-t-3 border-brutal',
    '[[data-modal-header]+&]:border-t-0',
])

const closeOnRight = '[--brutx-modal-close-side:right]'
export const modalCloseTextFlow = {
    dialog: closeOnRight,
    'sheet-left': '[--brutx-modal-close-side:left]',
    'sheet-right': closeOnRight,
} as const

// 仅首个文字块需要避开角落的关闭按钮。浮动占位结束后，后续文字可用整行宽度。
export const modalHeadingTextClasses = [
    'min-w-0 wrap-anywhere',
    'first:before:[float:var(--brutx-modal-close-side,none)] first:before:w-8 first:before:h-7',
] as const

// 仅被本文件 modalCloseButtonVariants 组装使用，不对外导出（无外部消费者）
const CLOSE_BUTTON_BASE_CLASSES = [
    'h-8 w-8 flex items-center justify-center',
    'border-3 border-brutal bg-brutal-bg text-brutal-fg',
    'shadow-brutal-sm',
    'transition-all duration-150 motion-reduce:transition-none',
    'hover:bg-brutal-destructive hover:text-brutal-destructive-foreground',
    brutalPress,
    brutalPressTarget,
    FOCUS_RING_CLASSES,
]

// 关闭按钮的定位类：dialog 与 sheet-right 均为右上角，抽取后单一来源，避免调整时漏改
const CLOSE_BUTTON_TOP_RIGHT = 'absolute right-4 top-4'
const CLOSE_BUTTON_TOP_LEFT = 'absolute left-4 top-4'

export const modalCloseButtonVariants = cva(CLOSE_BUTTON_BASE_CLASSES, {
    variants: {
        placement: {
            dialog: CLOSE_BUTTON_TOP_RIGHT,
            inline: 'shrink-0',
            'sheet-left': CLOSE_BUTTON_TOP_LEFT,
            'sheet-right': CLOSE_BUTTON_TOP_RIGHT,
        },
        motion: {
            default: brutalHoverLift,
            sm: brutalHoverLiftSm,
        },
    },
    defaultVariants: {
        placement: 'dialog',
        motion: 'default',
    },
})

export const modalFocusClasses = [
    // 全屏面板和贴边抽屉在边框内显示焦点，强制颜色下让系统轮廓与粗边框分离。
    FOCUS_RING_CLASSES,
    'focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-8 forced-colors:focus-visible:outline-[Highlight]',
    'scroll-py-2',
] as const

export const baseModalContentClasses = [
    ...modalFocusClasses,
    'transition-none',
    'bg-brutal-bg',
    'border-3 border-brutal',
    'shadow-brutal-xl',
    'rounded-brutal',
]
