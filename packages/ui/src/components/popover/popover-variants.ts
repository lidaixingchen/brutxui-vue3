import { cva } from 'class-variance-authority'
import { FOCUS_RING_CLASSES } from '@/lib/utils'
import { floatingContentAnimationClasses } from '@/lib/floating-animation-classes'
import { brutalFloatingSurfaceClasses } from '@/lib/floating-content-variants'

export const popoverContentVariants = cva(
    [
        'z-popover w-72 max-w-[calc(100vw-2rem)] max-h-[calc(var(--reka-popover-content-available-height)-var(--brutx-calendar-popper-gutter,0px))] overflow-y-auto scroll-py-2 wrap-anywhere p-4',
        FOCUS_RING_CLASSES,
        ...brutalFloatingSurfaceClasses,
        ...floatingContentAnimationClasses,
    ]
)
