import { cva } from 'class-variance-authority';
import { panelContainerSize } from '@/lib/container-classes';

export const chatRowVariants = cva([panelContainerSize, '@container grid w-full min-w-0 items-center gap-x-2 gap-y-1'], {
    variants: {
        avatar: {
            start: 'grid-cols-[auto_minmax(0,1fr)]',
            end: 'grid-cols-[minmax(0,1fr)_auto]',
            none: 'grid-cols-1',
        },
    },
});

export const chatContentVariants = cva('flex min-w-0 flex-col gap-1', {
    variants: {
        variant: {
            sent: 'items-end *:justify-self-end',
            received: 'items-start *:justify-self-start',
            system: 'items-center',
        },
        // 窄栏中姓名与头像共享首行，正文和时间各占一行。
        header: { true: '@max-3xs:contents [&>div]:col-span-full' },
    },
});

export const chatBubbleVariants = cva(
    [
        'relative min-w-0 max-w-[75%] wrap-anywhere whitespace-pre-wrap [unicode-bidi:plaintext] @max-sm:max-w-full @max-xs:px-2',
        'border-3 border-brutal rounded-brutal',
        'font-medium leading-relaxed',
    ],
    {
        variants: {
            variant: {
                sent: 'ms-auto',
                received: 'bg-brutal-bg text-brutal-fg me-auto shadow-brutal',
                system: 'px-4 py-2.5 text-xs bg-brutal-muted text-brutal-fg mx-auto text-center italic border-dashed shadow-none',
            },
            color: {
                default: '',
                primary: '',
                accent: '',
            },
            size: {
                sm: '',
                default: '',
                lg: '',
            },
        },
        compoundVariants: [
            { variant: ['sent', 'received'], size: 'sm', class: 'px-3 py-1.5 text-xs' },
            { variant: ['sent', 'received'], size: 'default', class: 'px-4 py-2.5 text-sm' },
            { variant: ['sent', 'received'], size: 'lg', class: 'px-5 py-3.5 text-base' },
            {
                variant: 'sent',
                color: 'default',
                class: 'bg-brutal-primary text-brutal-primary-foreground shadow-brutal',
            },
            {
                variant: 'sent',
                color: 'primary',
                class: 'bg-brutal-primary text-brutal-primary-foreground shadow-brutal-primary',
            },
            {
                variant: 'sent',
                color: 'accent',
                class: 'bg-brutal-accent text-brutal-accent-foreground shadow-brutal',
            },
        ],
        defaultVariants: {
            variant: 'received',
            color: 'default',
            size: 'default',
        },
    }
);

export const chatAvatarVariants = cva(
    [
        '@container/avatar shrink-0 overflow-hidden rounded-brutal border-3 border-brutal',
        'flex items-center justify-center font-bold',
        'bg-brutal-secondary text-brutal-secondary-foreground',
    ],
    {
        variants: {
            size: {
                sm: 'w-6 h-6 text-xs',
                default: 'w-8 h-8 text-xs',
                lg: 'w-10 h-10 text-sm',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    }
);
