import { cva } from 'class-variance-authority'
import { baseButtonVariants } from './shared-button-variants'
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
                glitch: 'glitch-button relative',
            },
            glitchSpeed: {
                slow: '[--glitch-duration:800ms]',
                medium: '[--glitch-duration:300ms]',
                fast: '[--glitch-duration:100ms]',
            },
            glitchDirection: {
                horizontal: 'glitch-horizontal',
                vertical: 'glitch-vertical',
                both: 'glitch-both',
            },
        },
        // glitchSpeed/glitchDirection 不设无条件默认值：否则所有按钮（含 effect: 'none'）都会被
        // 注入 glitch-horizontal / [--glitch-duration:...] 类造成 DOM 污染。
        // 由 Button.vue 仅在 effect === 'glitch' 时透传这两个变体，普通按钮不再输出任何 glitch 类。
        defaultVariants: {
            ...baseButtonVariants.defaultVariants,
            effect: 'none',
        },
    }
)
