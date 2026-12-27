import { cva } from 'class-variance-authority'

export const beforeAfterNoticeVariants = cva(
    'pointer-events-none absolute bottom-[min(--spacing(2),8cqb)] start-[min(--spacing(2),8cqi)] flex max-w-[calc(100%_-_--spacing(4))] items-center gap-1 border-2 border-brutal p-1 text-xs font-black shadow-brutal-sm',
    {
        variants: {
            failed: {
                true: 'bg-brutal-status-error text-brutal-status-error-foreground',
                false: 'bg-brutal-bg text-brutal-fg',
            },
        },
    },
)

// 分割线与裁切始终对应真实比例。手柄在端点给小号硬阴影留出空间，窄图中随短边收缩。
export const beforeAfterHandleVariants = cva(
    [
        '[--before-after-handle-size:min(calc(var(--spacing)*10),60cqi,60cqb)]',
        '[--before-after-shadow:max(var(--brutal-shadow-offset-x,4px),var(--brutal-shadow-offset-y,4px))]',
        '[--before-after-handle-inset:calc((var(--before-after-handle-size)_+_var(--before-after-shadow))/2)]',
        'absolute h-[var(--before-after-handle-size)] w-[var(--before-after-handle-size)] border-3 border-brutal rounded-brutal',
        'flex items-center justify-center pointer-events-none z-20 select-none',
    ],
    {
        variants: {
            disabled: {
                true: 'bg-brutal-muted text-brutal-fg',
                false: 'bg-brutal-primary text-brutal-primary-foreground shadow-brutal-sm',
            },
            orientation: {
                horizontal: 'left-[clamp(min(var(--before-after-handle-inset),50%),var(--before-after-handle-position),max(50%,calc(100%_-_var(--before-after-handle-inset))))] top-1/2 -translate-y-1/2 -translate-x-1/2',
                vertical: 'left-1/2 top-[clamp(min(var(--before-after-handle-inset),50%),var(--before-after-handle-position),max(50%,calc(100%_-_var(--before-after-handle-inset))))] -translate-x-1/2 -translate-y-1/2',
            },
        },
        defaultVariants: {
            orientation: 'horizontal',
            disabled: false,
        },
    }
)
