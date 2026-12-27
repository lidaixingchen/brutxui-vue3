import { cva } from 'class-variance-authority';
import { brutalHoverLift, brutalPress, brutalPressTarget } from '@/lib/brutal-interaction-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const kanbanColumnVariants = cva(
    [
        'flex flex-col gap-3 min-w-[min(100%,260px)] w-[280px] max-w-full',
        'border-3 border-brutal shadow-brutal rounded-brutal',
        'bg-brutal-muted p-3',
        'transition-shadow duration-200 motion-reduce:transition-none',
    ],
    {
        variants: {
            dragOver: {
                true: 'shadow-brutal-lg border-brutal-primary',
                false: '',
            },
        },
        defaultVariants: {
            dragOver: false,
        },
    }
);

export const kanbanColumnHeaderVariants = cva(
    [
        'flex items-center justify-between gap-2 mb-1',
        FOCUS_RING_CLASSES,
        'select-none',
        'transition-opacity duration-150 motion-reduce:transition-none',
        // 预留透明边框占位：dragOver 时仅切换颜色，避免 3px 边框出现造成尺寸跳变与内容位移
        'border-3 border-transparent',
    ],
    {
        variants: {
            dragging: {
                true: 'opacity-40',
                false: '',
            },
            dragOver: {
                true: 'border-brutal-primary rounded-brutal',
                false: '',
            },
        },
        defaultVariants: {
            dragging: false,
            dragOver: false,
        },
    }
);

export const kanbanCardVariants = cva(
    [
        'border-3 border-brutal shadow-brutal rounded-brutal',
        'bg-brutal-bg text-brutal-fg px-3 py-2',
        'aria-[grabbed=true]:bg-brutal-secondary aria-[grabbed=true]:text-brutal-secondary-foreground',
        'forced-colors:aria-[grabbed=true]:border-dashed',
        FOCUS_RING_CLASSES,
        'transition-all duration-150 motion-reduce:transition-none',
    ],
    {
        variants: {
            movable: { true: 'cursor-grab active:cursor-grabbing' },
            actionable: { true: '' },
            expanded: { true: 'bg-brutal-accent-subtle ring-2 ring-inset ring-brutal-ring' },
            dragging: {
                // 抵消基础类 brutalHoverLift/brutalPress 的 hover/active 位移与阴影，
                // 拖拽中鼠标悬停/按下时卡片保持静止，与 opacity-40 拖拽态视觉一致
                true: 'opacity-40 shadow-none hover:shadow-none hover:translate-x-0 hover:translate-y-0 active:translate-x-0 active:translate-y-0',
                false: '',
            },
        },
        compoundVariants: [
            { movable: true, dragging: false, class: [brutalHoverLift, brutalPress, brutalPressTarget] },
            { movable: false, actionable: true, dragging: false, class: ['cursor-pointer', brutalHoverLift, brutalPress, brutalPressTarget] },
        ],
        defaultVariants: {
            movable: true,
            actionable: false,
            dragging: false,
        },
    }
);
