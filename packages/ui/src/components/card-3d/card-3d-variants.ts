import { cva } from 'class-variance-authority'

export const CARD3D_SHADOW_OFFSETS = {
    default: 4,
} as const

export const DEFAULT_CARD3D_OFFSET_PX = CARD3D_SHADOW_OFFSETS.default

const shadowOffsets = {
    default: '[--card3d-offset:4px]',
    lg: '[--card3d-offset:8px]',
    xl: '[--card3d-offset:12px]',
}

export const card3dFrameVariants = cva(
    'relative isolate [contain:layout] mr-(--card3d-offset) mb-(--card3d-offset)',
    { variants: { shadow: shadowOffsets }, defaultVariants: { shadow: 'default' } },
)

export const card3dVariants = cva(
    [
        'relative min-w-0 wrap-anywhere',
        'border-3 border-brutal',
        'rounded-brutal',
        'transition-transform duration-200 motion-reduce:transition-none ease-out',
    ],
    {
        variants: {
            shadow: shadowOffsets,
            variant: {
                default: 'bg-brutal-bg text-brutal-fg',
                primary: 'bg-brutal-primary text-brutal-primary-foreground',
                accent: 'bg-brutal-accent text-brutal-accent-foreground',
                muted: 'bg-brutal-muted text-brutal-muted-foreground',
            },
        },
        defaultVariants: {
            shadow: 'default',
            variant: 'default',
        },
    }
)

// pointer-events-none：阴影层仅作视觉底色，即使 z-index 控制被样式覆盖也不会拦截
// 卡片的 pointermove/click 事件
export const card3dShadowClasses =
    'absolute top-[var(--card3d-offset,0px)] left-[var(--card3d-offset,0px)] size-full border-3 border-brutal rounded-brutal bg-[var(--brutal-shadow-color,var(--brutal-fg))] transition-transform duration-200 motion-reduce:transition-none ease-out -z-10 pointer-events-none'
