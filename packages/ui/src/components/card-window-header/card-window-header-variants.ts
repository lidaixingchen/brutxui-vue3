import { cva } from 'class-variance-authority'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

/** 工控窗口顶栏容器：muted 底 + 实体粗线与卡身分隔 */
export const cardWindowHeaderVariants = cva(
    [
        'flex flex-wrap items-center justify-between gap-x-3 gap-y-2',
        'border-b-3 border-brutal',
        'bg-brutal-muted',
        'px-3 py-2',
    ],
    {
        variants: {},
        defaultVariants: {},
    },
)

/** 窗口顶栏控制按钮变体（最小化、最大化、关闭等 ASCII 机械按钮） */
export const cardWindowHeaderButtonVariants = cva(
    [
        'inline-flex items-center justify-center',
        'min-h-8 min-w-8 px-1 py-0 whitespace-nowrap',
        'border-2 border-brutal bg-brutal-bg shadow-brutal-sm hover:no-underline active:no-underline',
        'font-mono text-xs font-bold uppercase',
        'transition-colors duration-150 motion-reduce:transition-none cursor-pointer select-none rounded-brutal',
        FOCUS_RING_CLASSES,
    ],
    {
        variants: {
            action: {
                default: 'text-brutal-fg hover:bg-brutal-accent hover:text-brutal-accent-foreground active:bg-brutal-accent active:text-brutal-accent-foreground',
                close: [
                    'text-brutal-fg',
                    'hover:bg-brutal-destructive hover:text-brutal-destructive-foreground',
                    'active:bg-brutal-destructive active:text-brutal-destructive-foreground',
                ],
            },
        },
        defaultVariants: {
            action: 'default',
        },
    },
)

/** 三色微型指示方块（红黄绿，语义令牌着色） */
export const cardWindowHeaderLampVariants = cva(
    [
        'pointer-events-none grid shrink-0 place-items-center border-2 border-brutal',
        'transition-opacity duration-150 motion-reduce:transition-none',
        'group-hover/window-lamp:opacity-75 group-active/window-lamp:opacity-90',
    ],
    {
        variants: {
            interactive: { true: 'size-5', false: 'size-3' },
            color: {
                close: 'bg-brutal-destructive text-brutal-destructive-foreground',
                minimize: 'bg-brutal-accent text-brutal-accent-foreground',
                maximize: 'bg-brutal-status-success text-brutal-status-success-foreground',
            },
        },
        defaultVariants: {
            color: 'close',
            interactive: false,
        },
    },
)

export const cardWindowHeaderLampButtonClasses = [
    'group/window-lamp grid size-7 shrink-0 cursor-pointer place-items-center rounded-brutal border-0 p-0 hover:bg-brutal-bg active:bg-brutal-bg',
    FOCUS_RING_CLASSES,
]
