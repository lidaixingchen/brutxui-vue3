import { brutalHoverLift, brutalPress, brutalPressStacked, brutalPressTarget } from '@/lib/brutal-interaction-variants'

const textButtonLayout = 'max-w-full whitespace-normal wrap-anywhere aria-busy:flex-wrap'
const raisedButtonInteraction = ['shadow-brutal', brutalHoverLift, brutalPress, brutalPressTarget]

export const buttonVariantOptions = [
    'default',
    'primary',
    'secondary',
    'accent',
    'danger',
    'success',
    'outline',
    'ghost',
    'link',
] as const

/** 装饰形态维度：与色系变体正交可组合；none 为默认且不输出任何额外类 */
export const buttonFlairOptions = [
    'none',
    'stacked',
    'hazard',
    'ticket',
] as const

export const buttonSizeOptions = [
    'sm',
    'default',
    'lg',
    'xl',
    'icon',
] as const

export type ButtonVariant = (typeof buttonVariantOptions)[number]
export type ButtonSize = (typeof buttonSizeOptions)[number]
export type ButtonFlair = (typeof buttonFlairOptions)[number]

export const baseButtonVariants = {
    variants: {
        variant: {
            default: [
                'bg-brutal-bg text-brutal-fg',
                ...raisedButtonInteraction,
            ],
            primary: [
                'bg-brutal-primary text-brutal-primary-foreground',
                ...raisedButtonInteraction,
            ],
            secondary: [
                'bg-brutal-secondary text-brutal-secondary-foreground',
                ...raisedButtonInteraction,
            ],
            accent: [
                'bg-brutal-accent text-brutal-accent-foreground',
                ...raisedButtonInteraction,
            ],
            /* 键名沿用 danger（全库组件变体键惯例），样式映射 v0.9.0 重命名的 brutal-destructive token */
            danger: [
                'bg-brutal-destructive text-brutal-destructive-foreground',
                ...raisedButtonInteraction,
            ],
            success: [
                'bg-brutal-success text-brutal-success-foreground',
                ...raisedButtonInteraction,
            ],
            outline: [
                'bg-transparent text-current border-current',
                'hover:bg-brutal-fg hover:text-brutal-bg',
                ...raisedButtonInteraction,
            ],
            /* ghost/link 为低强调变体：刻意不引用 brutalHoverLift（位移+阴影），
               悬浮反馈仅用背景/下划线保持克制，与 outline 的悬浮反色+位移+阴影形成强度梯度 */
            ghost: [
                'bg-transparent text-current border-transparent',
                'shadow-none',
                'hover:bg-brutal-muted hover:text-brutal-fg hover:border-current',
                'active:bg-brutal-muted active:text-brutal-fg active:border-current',
            ],
            link: [
                'bg-transparent text-current border-transparent',
                'shadow-none underline-offset-4',
                'hover:underline active:underline',
            ],
        },
        size: {
            sm: [textButtonLayout, 'min-h-9 px-3 py-1 text-sm'],
            // 窄栏先收紧左右留白，为较大的字号预留更宽的文字区。最小内边距避开票据切口与斜纹。
            default: [textButtonLayout, 'min-h-11 px-[clamp(--spacing(2),50%_-_--spacing(14),--spacing(5))] py-1.5 text-base'],
            lg: [textButtonLayout, 'min-h-14 px-[clamp(--spacing(2),50%_-_--spacing(16),--spacing(8))] py-2.5 text-lg'],
            xl: [textButtonLayout, 'min-h-16 px-[clamp(--spacing(2),50%_-_--spacing(18),--spacing(10))] py-3.5 text-xl'],
            icon: 'h-11 w-11 p-0',
        },
        flair: {
            none: '',
            stacked: [
                'shadow-brutal-stacked hover:shadow-brutal-stacked',
                brutalPressTarget,
                '[--brutx-press-depth:1.5]',
                brutalPressStacked,
            ],
            hazard: [
                'button-hazard-label bg-brutal-yellow',
                'text-brutal-black hover:text-brutal-black active:text-brutal-black',
            ],
            ticket: [
                // 票据撕口：左右中缝半圆缺口（工具类经 prebuild:tokens 双端分发）
                'button-ticket-notch hover:[mask-clip:no-clip] active:[mask-clip:no-clip]',
            ],
        },
    },
    defaultVariants: {
        variant: 'default',
        size: 'default',
        flair: 'none',
    } as const,
}
