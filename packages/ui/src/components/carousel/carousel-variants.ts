import { cva } from 'class-variance-authority';
import { FOCUS_RING_CLASSES } from '@/lib/utils';

export const carouselDotButtonClasses = [
    'group/carousel-dot pointer-events-auto grid size-6 shrink-0 cursor-pointer place-items-center rounded-brutal first:ms-auto last:me-auto',
    FOCUS_RING_CLASSES,
];

export const carouselRootVariants = cva(
    'relative overflow-hidden border-3 border-brutal shadow-brutal rounded-brutal',
    {
        variants: {
            size: {
                sm: 'h-48',
                md: 'h-64',
                lg: 'h-96',
                full: 'h-full',
                default: '',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
);

export const carouselButtonVariants = cva(
    [
        'absolute z-10 top-1/2 -translate-y-1/2',
        'flex items-center justify-center',
        'bg-brutal-bg border-3 border-brutal shadow-brutal rounded-brutal',
        'w-10 h-10 cursor-pointer',
        'transition-all duration-150 motion-reduce:transition-none',
        /* 组件私有：配合 top-1/2 绝对定位，强耦合布局；enabled 限定避免禁用态仍响应 hover/active 位移阴影 */
        'enabled:hover:shadow-brutal-lg enabled:hover:-translate-x-0.5 enabled:hover:-translate-y-[calc(50%_+_2px)]',
        'enabled:active:translate-x-[var(--brutal-shadow-offset-x,4px)] enabled:active:translate-y-[calc(-50%_+_var(--brutal-shadow-offset-y,4px))] enabled:active:shadow-none',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-brutal',
    ],
    {
        variants: {
            direction: {
                prev: 'start-2',
                next: 'end-2',
            },
        },
        defaultVariants: {
            direction: 'prev',
        },
    }
);
