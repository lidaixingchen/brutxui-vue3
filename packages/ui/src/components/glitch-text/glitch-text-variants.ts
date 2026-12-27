import { cva } from 'class-variance-authority'
import { glitchDirectionClasses, glitchSpeedClasses } from '@/lib/glitch-variants'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const glitchTextVariants = cva(
    'brutx-glitch glitch-text relative inline-block max-w-full wrap-anywhere font-black tracking-wide text-brutal-fg',
    {
        variants: {
            speed: glitchSpeedClasses,
            direction: glitchDirectionClasses,
            interactive: {
                true: [
                    'min-h-6 min-w-6 cursor-pointer select-none underline decoration-2 underline-offset-4',
                    'hover:decoration-double aria-pressed:bg-brutal-accent aria-pressed:text-brutal-accent-foreground',
                    'aria-pressed:decoration-double forced-colors:aria-pressed:outline',
                    FOCUS_RING_CLASSES,
                ],
            },
        },
        defaultVariants: {
            speed: 'medium',
            direction: 'horizontal',
        },
    }
)
