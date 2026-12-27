import { cva } from 'class-variance-authority'

export const timelineDotVariants = cva(
    [
        'flex items-center justify-center border-3 border-brutal transition-all duration-150 motion-reduce:transition-none shrink-0 z-10 font-black text-xs',
    ],
    {
        variants: {
            variant: {
                default: 'bg-brutal-bg text-brutal-fg shadow-brutal-sm',
                primary: 'bg-brutal-primary text-brutal-primary-foreground shadow-brutal-sm',
                secondary: 'bg-brutal-secondary text-brutal-secondary-foreground shadow-brutal-sm',
                accent: 'bg-brutal-accent text-brutal-accent-foreground shadow-brutal-sm',
                success: 'bg-brutal-success text-brutal-success-foreground shadow-brutal-sm',
                danger: 'bg-brutal-destructive text-brutal-destructive-foreground shadow-brutal-sm',
            },
            shape: {
                circle: 'rounded-full h-8 w-8',
                square: 'rounded-none h-8 w-8',
                diamond: 'rotate-45 h-7 w-7 [&>*]:-rotate-45',
            },
        },
        defaultVariants: {
            variant: 'accent',
            shape: 'circle',
        },
    }
)

export const timelineItemVariants = cva('relative flex min-w-0 gap-4 wrap-anywhere', {
    variants: {
        orientation: {
            vertical: 'flex-row items-stretch last:[&>[data-timeline-separator]>[data-timeline-connector]]:mb-0',
            horizontal: 'flex-col items-center min-w-[min(100%,--spacing(48))] flex-1 last:[&>[data-timeline-separator]>[data-timeline-connector]]:end-0',
        },
        alternate: {
            true: [
                '@lg/timeline:has-[>[data-timeline-separator]]:grid @lg/timeline:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
                '@lg/timeline:[&>[data-timeline-separator]]:col-start-2 @lg/timeline:[&>[data-timeline-separator]]:row-start-1',
                '@lg/timeline:[&>[data-timeline-content]]:row-start-1',
            ],
        },
        side: {
            start: '@lg/timeline:[&>[data-timeline-content]]:col-start-1 @lg/timeline:[&>[data-timeline-content]]:text-end',
            end: '@lg/timeline:[&>[data-timeline-content]]:col-start-3',
        },
    },
})
