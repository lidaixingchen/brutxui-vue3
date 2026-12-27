import { cva } from 'class-variance-authority';
import { panelContainerSize } from '@/lib/container-classes';
import { FOCUS_RING_CLASSES } from '@/lib/utils';
import { brutalHoverLiftSmNoX, brutalPress, brutalVerticalPressTarget } from '@/lib/brutal-interaction-variants';

// 两端留白和相邻目标的间隔相同，滚动区宽度为完整步长的整数倍再加一份留白。
export const carouselDotStripVariants = cva([
    'mx-auto flex min-w-0 max-w-full gap-(--dot-gap) p-(--dot-gap) scroll-p-(--dot-gap)',
    '[--dot-step:calc(var(--dot-size)_+_var(--dot-gap))]',
    'supports-[width:round(1px,1px)]:max-w-[calc(round(down,100%_-_var(--dot-gap),var(--dot-step))_+_var(--dot-gap))]',
], {
    variants: {
        interactive: {
            true: [
                '[--dot-size:--spacing(6)] [--dot-gap:--spacing(1)]',
                'snap-x snap-mandatory overflow-x-auto scrollbar-brutal [scrollbar-width:thin]',
            ],
            false: 'pointer-events-none overflow-hidden [--dot-size:--spacing(2.5)] [--dot-gap:--spacing(2)]',
        },
        top: {
            true: 'col-start-1 -col-end-1 row-start-1',
            false: 'col-start-3 row-start-3',
        },
        playback: { true: '', false: '' },
    },
    compoundVariants: [
        { top: true, playback: true, class: 'col-start-3' },
    ],
})

export const carouselDotButtonClasses = [
    'group/carousel-dot pointer-events-auto grid size-(--dot-size) shrink-0 snap-start cursor-pointer place-items-center rounded-brutal first:ms-auto last:me-auto',
    FOCUS_RING_CLASSES,
];

// 内容单独占一行，高度由内容或预设决定。底栏两端留给翻页按钮，中间的页点可以滚动。
export const carouselFrameClasses = [
    panelContainerSize,
    '@container/carousel relative grid',
    'grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] grid-rows-[auto_minmax(0,1fr)_auto] items-center',
    'bg-brutal-bg text-brutal-fg',
]

export const carouselProgressVariants = cva('pointer-events-none col-span-full border-brutal bg-brutal-bg', {
    variants: {
        bottom: {
            true: 'row-start-5 border-t-3',
            false: 'row-start-1 border-b-3',
        },
    },
})

const navigationButtonClasses = [
    'm-1.5 size-9 cursor-pointer transition-[translate,box-shadow,background-color]',
    '@max-3xs/carousel:m-1 @max-3xs/carousel:size-8',
    '@max-[8rem]/carousel:size-6 @max-[8rem]/carousel:[&>svg]:size-4',
    'disabled:cursor-not-allowed disabled:opacity-50',
]
export const carouselPlaybackVariants = cva([navigationButtonClasses, 'col-start-1 justify-self-start'], {
    variants: {
        top: {
            true: 'col-span-2 row-start-1 @max-[7rem]/carousel:me-0',
            false: 'row-start-3 @max-[10rem]/carousel:row-start-4',
        },
        withFraction: { true: '', false: '' },
        alone: { true: '', false: '' },
    },
    compoundVariants: [
        {
            top: false, withFraction: true,
            class: '@max-[14rem]/carousel:col-span-2 @max-[14rem]/carousel:row-start-4 @max-[7rem]/carousel:me-0',
        },
        { top: false, withFraction: false, class: '@max-[10rem]/carousel:col-span-full @max-[10rem]/carousel:justify-self-center' },
        { top: false, alone: true, class: 'col-span-full justify-self-center' },
    ],
})

export const carouselArrowVariants = cva([navigationButtonClasses, 'row-start-3'], {
    variants: {
        direction: {
            prev: 'col-start-2 @max-[7rem]/carousel:me-0',
            next: 'col-start-5 @max-[7rem]/carousel:ms-0',
        },
    },
})

export const carouselFractionVariants = cva([
    'm-1 px-1 py-0.5 border-3 border-brutal rounded-brutal bg-brutal-bg text-xs font-bold tabular-nums',
    'min-w-0 max-w-full wrap-anywhere text-center',
], {
    variants: {
        bottom: {
            true: 'row-start-3',
            false: 'col-start-1 -col-end-1 row-start-1 justify-self-end',
        },
        withDots: { true: '', false: '' },
        playback: { true: '', false: '' },
    },
    compoundVariants: [
        { bottom: false, playback: true, class: 'col-start-3 @max-[8rem]/carousel:mx-0.5 @max-[8rem]/carousel:px-0.5' },
        { bottom: true, withDots: false, class: 'col-start-3 col-span-2 justify-self-center' },
        {
            bottom: true, playback: true,
            class: [
                '@max-[14rem]/carousel:col-start-3 @max-[14rem]/carousel:-col-end-1',
                '@max-[14rem]/carousel:row-start-4 @max-[14rem]/carousel:justify-self-end',
                '@max-[8rem]/carousel:mx-0.5 @max-[8rem]/carousel:px-0.5',
            ],
        },
        {
            bottom: true, withDots: true, playback: true, class: 'col-start-4',
        },
        {
            bottom: true, withDots: true, playback: false,
            class: 'col-start-4 @max-[11rem]/carousel:col-span-full @max-[11rem]/carousel:row-start-4 @max-[11rem]/carousel:justify-self-center',
        },
    ],
})

export const carouselThumbnailVariants = cva([
    'shrink-0 cursor-pointer rounded-brutal border-3 border-brutal transition-all duration-150 motion-reduce:transition-none',
    FOCUS_RING_CLASSES,
    brutalHoverLiftSmNoX,
    brutalPress,
    brutalVerticalPressTarget,
], {
    variants: { size: { sm: 'size-12', md: 'size-16', lg: 'size-20' } },
    defaultVariants: { size: 'sm' },
})

export const carouselStripVariants = cva(
    'flex min-w-0 shrink-0 scroll-p-1 overflow-auto p-1 scrollbar-brutal [scrollbar-width:thin] [justify-content:safe_center]',
    {
        variants: {
            side: {
                true: [
                    '@max-3xs/gallery:col-span-full @3xs/gallery:h-0 @3xs/gallery:min-h-full',
                    '@3xs/gallery:flex-col @3xs/gallery:justify-start',
                ],
                false: '',
            },
            first: { true: '', false: '' },
        },
        compoundVariants: [{ side: true, first: true, class: '@3xs/gallery:order-first' }],
    },
)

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
