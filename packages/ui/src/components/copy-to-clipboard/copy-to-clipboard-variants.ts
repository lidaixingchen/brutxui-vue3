import { cva } from 'class-variance-authority'
import { brutalHoverLift, brutalPress, brutalPressedState, brutalPressTarget } from '@/lib/brutal-interaction-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const copyToClipboardVariants = cva(
    [
        'inline-flex max-w-full flex-wrap items-center justify-center gap-2 font-black tracking-wide whitespace-normal wrap-anywhere',
        'border-3 border-brutal transition-all duration-150 motion-reduce:transition-none',
        'rounded-brutal shadow-brutal select-none cursor-pointer',
        'disabled:opacity-50 disabled:pointer-events-none',
        FOCUS_RING_CLASSES,
    ],
    {
        variants: {
            variant: {
                default: 'bg-brutal-bg text-brutal-fg',
                primary: 'bg-brutal-primary text-brutal-primary-foreground',
                outline: 'bg-transparent text-brutal-fg',
            },
            size: {
                sm: 'min-h-9 px-3 py-1 text-sm',
                default: 'min-h-11 px-[clamp(--spacing(2),50%_-_--spacing(14),--spacing(5))] py-1.5 text-base',
                lg: 'min-h-14 px-[clamp(--spacing(2),50%_-_--spacing(14),--spacing(7))] py-2.5 text-lg',
            },
            state: {
                idle: ['hover:bg-brutal-muted hover:text-brutal-fg', brutalHoverLift, brutalPress, brutalPressTarget],
                // transition-none：copied/failed 为「保持按下」的瞬时状态，配合 base 的
                // transition-all 会使状态切回时重放 2px 位移过渡（弹回残留）；twMerge 下
                // transition-none 与 transition-all 同组，后者被可靠移除
                copied: `bg-brutal-success text-brutal-success-foreground ${brutalPressedState} transition-none`,
                failed: `bg-brutal-destructive text-brutal-destructive-foreground ${brutalPressedState} transition-none`,
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
            state: 'idle',
        },
    }
)
