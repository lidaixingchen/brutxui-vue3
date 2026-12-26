import { cva } from 'class-variance-authority'

export const tagsInputItemVariants = cva(
    [
        'relative flex items-center gap-1.5 ps-4 pe-2.5 py-1 max-w-full',
        'border-3 border-brutal font-black text-sm rounded-brutal shadow-brutal-sm transition-all motion-reduce:transition-none',
        /* 便签交替倾斜，悬停通过阴影强调层次，删除按钮独立响应按压。 */
        '[&:nth-child(odd)]:-rotate-1 [&:nth-child(even)]:rotate-[1.5deg]',
        'hover:shadow-brutal data-[disabled]:cursor-not-allowed data-[disabled]:border-dashed data-[disabled]:bg-brutal-muted data-[disabled]:text-brutal-fg data-[disabled]:shadow-none data-[disabled]:hover:shadow-none',
        /* 打孔装饰始终位于文字起始侧。 */
        'before:absolute before:start-1 before:top-1/2 before:-translate-y-1/2',
        'before:size-1.5 before:rounded-full before:bg-brutal-bg before:border before:border-brutal before:content-[""]',
        'data-[state=active]:ring-2 data-[state=active]:ring-brutal-ring data-[state=active]:ring-offset-1 data-[state=active]:ring-offset-brutal-bg data-[state=active]:outline-hidden',
    ],
    {
        variants: {
            variant: {
                default: 'bg-brutal-bg text-brutal-fg',
                primary: 'bg-brutal-primary text-brutal-primary-foreground',
                secondary: 'bg-brutal-secondary text-brutal-secondary-foreground',
                accent: 'bg-brutal-accent text-brutal-accent-foreground',
                danger: 'bg-brutal-destructive text-brutal-destructive-foreground',
                success: 'bg-brutal-success text-brutal-success-foreground',
            },
        },
        defaultVariants: {
            variant: 'primary',
        },
    }
)
