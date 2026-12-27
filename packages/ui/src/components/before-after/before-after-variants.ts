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

// 层级契约（调整相对顺序会让交互静默失效，请勿改动）：
//   sliderLine z-10 < handle z-20 < range input z-30
// 手柄使用 pointer-events-none，交互由底层透明 range input 处理，请勿移除 range input
// 定位契约：
//   orientation=vertical 变体不含 top-*，纵向位置由调用方（BeforeAfter.vue）经内联 style 注入
//   `top: <value>%`（sliderStyle）；独立复用该变体时必须自行提供纵向定位，否则手柄落在容器顶部

export const beforeAfterHandleVariants = cva(
    [
        'absolute [--before-after-handle-size:calc(var(--spacing)*10)] [--before-after-handle-inset:calc(var(--before-after-handle-size)*0.5)] h-[var(--before-after-handle-size)] w-[var(--before-after-handle-size)] border-3 border-brutal bg-brutal-primary rounded-brutal shadow-brutal-sm',
        'flex items-center justify-center pointer-events-none z-20 select-none',
    ],
    {
        variants: {
            orientation: {
                horizontal: 'left-[clamp(min(var(--before-after-handle-inset),50%),var(--before-after-handle-position),max(50%,calc(100%_-_var(--before-after-handle-inset))))] top-1/2 -translate-y-1/2 -translate-x-1/2',
                vertical: 'left-1/2 top-[clamp(min(var(--before-after-handle-inset),50%),var(--before-after-handle-position),max(50%,calc(100%_-_var(--before-after-handle-inset))))] -translate-x-1/2 -translate-y-1/2',
            },
        },
        defaultVariants: {
            orientation: 'horizontal',
        },
    }
)
