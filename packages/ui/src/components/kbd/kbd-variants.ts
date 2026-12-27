import { cva } from 'class-variance-authority'
import { chipBaseClasses, chipColorVariants } from '@/lib/chip-variants'

export const kbdVariants = cva(
    [
        ...chipBaseClasses,
        'max-w-full justify-center text-center whitespace-normal wrap-anywhere',
        'font-mono font-bold tracking-normal',
        'border-b-4 shadow-brutal-sm active:shadow-brutal-inset',
        'forced-colors:active:forced-color-adjust-none forced-colors:active:bg-[Highlight] forced-colors:active:text-[HighlightText]',
    ],
    {
        variants: {
            variant: {
                default: chipColorVariants.default,
                primary: chipColorVariants.primary,
                secondary: chipColorVariants.secondary,
                accent: chipColorVariants.accent,
                backlit: [
                    'bg-brutal-black',
                    'text-[color-mix(in_srgb,var(--brutal-accent),var(--brutal-kbd-backlight-glow,var(--brutal-bg))_20%)]',
                ],
            },
            size: {
                sm: 'px-1.5 py-0.5 text-xs min-w-5',
                md: 'px-2 py-1 text-sm min-w-7',
                lg: 'px-3 py-1.5 text-base min-w-9',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'md',
        },
    }
)
