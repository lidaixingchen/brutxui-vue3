import { cva } from 'class-variance-authority'

export const marqueeContainerVariants = cva(
    [
        // 两条轨道共用同一物理起点，文字方向只影响轨道内部的排版。
        'group/marquee relative grid w-full min-w-0 grid-cols-1 overflow-hidden',
        'border-y-3 border-brutal',
        'font-black uppercase select-none',
    ],
    {
        variants: {
            interactive: { true: 'select-text' },
            fade: {
                true: '[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] motion-reduce:[mask-image:none]',
                false: '',
            },
            variant: {
                default: 'bg-brutal-bg text-brutal-fg',
                primary: 'bg-brutal-primary text-brutal-primary-foreground',
                accent: 'bg-brutal-accent text-brutal-accent-foreground',
                muted: 'bg-brutal-muted text-brutal-muted-foreground',
            },
            size: {
                sm: 'py-2 text-sm tracking-wider',
                default: 'py-4 text-xl tracking-widest',
                lg: 'py-6 text-2xl tracking-widest',
            },
        },
        defaultVariants: {
            fade: false,
            variant: 'default',
            size: 'default',
        },
    }
)

export const marqueeTrackVariants = cva(
    [
        // 两条轨道各留半个间距，交界与相邻条目的间距一致。
        'col-start-1 row-start-1 flex w-max min-w-full items-center justify-around gap-4 px-2 [justify-self:left]',
        'motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:wrap-anywhere motion-reduce:px-4',
    ],
    {
        variants: {
            interactive: { true: 'w-full flex-wrap justify-center wrap-anywhere px-4' },
            direction: {
                left: 'animate-marquee-left',
                right: 'animate-marquee-right',
            },
            paused: { true: '[animation-play-state:paused]!' },
            pauseOnHover: {
                true: 'group-hover/marquee:[animation-play-state:paused]!',
                false: '',
            },
        },
        defaultVariants: {
            direction: 'left',
            pauseOnHover: false,
        },
    }
)
