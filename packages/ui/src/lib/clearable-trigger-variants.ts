import { FOCUS_RING_CLASSES } from './utils'

// 触发按钮跨整行，清除按钮作为同级控件独占一列，列宽由图标实际尺寸决定。
const controlBaseClasses = 'relative grid w-full min-w-0 items-center gap-x-1'
export const clearableControlClasses = `${controlBaseClasses} grid-cols-[minmax(0,1fr)_[clear]_auto_[indicator]_auto]`
export const clearableIconControlClasses = `${controlBaseClasses} grid-cols-[auto_minmax(0,1fr)_[clear]_auto_[indicator]_auto]`
export const clearableTriggerClasses = 'col-span-full row-start-1 grid w-full min-w-0 grid-cols-subgrid content-center items-center'
export const clearableIndicatorClasses = 'col-start-[indicator] row-start-1'
export const clearableTextClasses = 'min-w-0 truncate text-start'
export const clearableButtonClasses = [
    'relative col-start-[clear] row-start-1 inline-flex size-6 items-center justify-center place-self-center',
    'rounded-brutal text-brutal-fg hover:bg-brutal-muted',
    FOCUS_RING_CLASSES,
].join(' ')
