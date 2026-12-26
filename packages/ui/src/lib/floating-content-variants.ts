import { floatingContentAnimationClasses } from './floating-animation-classes'

export const floatingContentSideOffsets = {
    popover: 8,
    dropdownMenu: 6,
    tooltip: 6,
} as const

// 浮动表面共用框架（边框/阴影/圆角），供正/反两种配色变体复用，单一事实来源
export const floatingSurfaceFrameClasses = [
    'border-3 border-brutal rounded-brutal shadow-brutal',
] as const

export const brutalFloatingSurfaceClasses = [
    'bg-brutal-bg text-brutal-fg',
    ...floatingSurfaceFrameClasses,
] as const

// 一行文字占 6 个间距单位，扣除描边后平分上下留白。列表两端保留 1px 补足滚动坐标的取整误差。
export const searchablePopoverClasses = [
    'flex flex-col w-(--reka-popover-trigger-width) p-0',
    '[--brutx-search-half:calc(var(--reka-popover-content-available-height)/2_-_var(--brutal-border-width,3px))]',
    '[--brutx-search-row-py:clamp(0px,calc((var(--brutx-search-half)_-_--spacing(6)_-_var(--brutal-border-width,3px))/2),--spacing(1))]',
    '[--brutx-search-gap:clamp(1px,calc(var(--brutx-search-half)_-_--spacing(12)),--spacing(2))]',
] as const

export const selectionMessageClasses = 'min-h-0 overflow-y-auto wrap-anywhere text-center text-sm font-bold text-brutal-muted-foreground'

export const inverseFloatingSurfaceClasses = [
    'bg-brutal-fg text-brutal-bg',
    ...floatingSurfaceFrameClasses,
] as const

// 直接复用共享动画类：进入动画统一带 data-[state=open]: 前缀（避免关闭态/forceMount 时
// 无条件进入动画与退场动画叠加），与 floating-animation-classes.ts 保持一致，消除两套写法漂移
export const tooltipFloatingAnimationClasses = floatingContentAnimationClasses
