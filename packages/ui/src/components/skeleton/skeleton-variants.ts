import { cva, type VariantProps } from 'class-variance-authority'

export const skeletonVariants = cva(['animate-pulse motion-reduce:animate-none', 'border-3 border-brutal'], {
    variants: {
        variant: {
            default: 'bg-brutal-muted',
            primary: 'bg-brutal-primary/30',
            secondary: 'bg-brutal-secondary/30',
            accent: 'bg-brutal-accent/30',
        },
        size: {
            sm: 'h-8',
            default: 'h-10',
            lg: 'h-14',
            xl: 'h-20',
        },
        shape: {
            rect: 'rounded-brutal',
            circle: 'rounded-full',
        },
        /* 加载质感效果：CRT 扫描线 / ASCII 终端块闪烁 */
        effect: {
            none: '',
            scanlines: 'bg-pattern-scanlines',
            ascii: ['flex items-center justify-center overflow-hidden'],
        },
    },
    defaultVariants: {
        variant: 'default',
        size: 'default',
        shape: 'rect',
        effect: 'none',
    },
})

type SkeletonSize = NonNullable<VariantProps<typeof skeletonVariants>['size']>

export const skeletonCircleWidthVariants: Record<SkeletonSize, string> = {
    sm: 'w-8',
    default: 'w-10',
    lg: 'w-14',
    xl: 'w-20',
}

export type SkeletonVariantProps = VariantProps<typeof skeletonVariants>
