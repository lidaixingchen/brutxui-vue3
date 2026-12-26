const snapTimingClass = '[animation-timing-function:var(--ease-brutal-snap)]'

const fadeZoomEnterClasses = [
    'data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
    snapTimingClass,
] as const

const fadeZoomLeaveClasses = [
    'data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
] as const

export const fadeZoomAnimationClasses = [...fadeZoomEnterClasses, ...fadeZoomLeaveClasses] as const

const floatingSlideClasses = [
    'data-[side=bottom]:slide-in-from-top-2',
    'data-[side=left]:slide-in-from-right-2',
    'data-[side=right]:slide-in-from-left-2',
    'data-[side=top]:slide-in-from-bottom-2',
] as const

// Presence 会保留正在退场的内容、焦点和事件处理。可操作面板只在入场时播放动画。
export const floatingContentAnimationClasses = [
    'data-[state=open]:animate-in',
    ...fadeZoomEnterClasses,
    ...floatingSlideClasses,
] as const

export const tooltipFloatingAnimationClasses = [
    'data-[state=instant-open]:animate-in data-[state=delayed-open]:animate-in',
    'fade-in-0 zoom-in-95',
    snapTimingClass,
    ...floatingSlideClasses,
    'data-[state=closed]:animate-out',
    ...fadeZoomLeaveClasses,
] as const

export const centeredModalAnimationClasses = [
    'data-[state=open]:animate-in data-[state=closed]:animate-out',
    'duration-200',
    ...fadeZoomAnimationClasses,
    // v4 下 translate-x/y 编译为独立 translate 属性（不再写入 transform），
    // 居中位移与动画 transform 叠加，slide-in/out 补偿会产生偏移；
    // 仅保留 fade/zoom，居中由 translate 属性本身保证
] as const
