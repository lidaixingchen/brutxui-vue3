import { cva } from 'class-variance-authority'
import { baseButtonVariants } from './shared-button-variants'
import { glitchDirectionClasses, glitchSpeedClasses } from '@/lib/glitch-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

// asChild 的根节点由插槽提供，指示器随根节点排版并继承其前景色。
export const buttonChildLoaderVariants = cva([
    'before:shrink-0 before:rounded-full before:border-2 before:border-solid before:border-current before:border-e-transparent',
    'before:animate-spin motion-reduce:before:animate-none',
    'forced-colors:before:forced-color-adjust-none forced-colors:before:text-[ButtonText]',
], {
    variants: {
        size: {
            sm: 'before:size-3',
            default: 'before:size-4',
            lg: 'before:size-5',
            xl: 'before:size-6',
            icon: 'before:size-4',
        },
    },
    defaultVariants: { size: 'default' },
})

export const buttonBusyIconClasses = 'gap-0 text-[length:0] [&>:not([data-slot=button-loader])]:sr-only'

export const buttonVariants = cva(
    [
        'inline-flex items-center justify-center gap-2',
        'border-3 border-brutal',
        'rounded-brutal',
        'font-black tracking-wide',
        'transition-all duration-150 motion-reduce:transition-none',
        FOCUS_RING_CLASSES,
        'disabled:opacity-50 disabled:pointer-events-none',
    ],
    {
        variants: {
            ...baseButtonVariants.variants,
            effect: {
                none: '',
                glitch: 'brutx-glitch glitch-button relative',
            },
            glitchSpeed: glitchSpeedClasses,
            glitchDirection: glitchDirectionClasses,
        },
        // 仅在启用故障效果时由 Button 提供速度和方向。
        defaultVariants: {
            ...baseButtonVariants.defaultVariants,
            effect: 'none',
        },
    }
)
