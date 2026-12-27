import { cva } from 'class-variance-authority'
import { formToggleBorderFeedback, formToggleSizeClasses, formToggleVariantColors } from '@/lib/form-toggle-base'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const radioGroupItemVariants = cva(
    [
        'peer shrink-0 aspect-square flex items-center justify-center',
        'border-3 border-brutal bg-brutal-bg text-brutal-fg',
        'shadow-brutal-sm',
        'transition-colors duration-150 motion-reduce:transition-none',
        formToggleBorderFeedback,
        FOCUS_RING_CLASSES,
        'disabled:opacity-50 disabled:pointer-events-none',
    ],
    {
        variants: {
            variant: {
                default: formToggleVariantColors.primary,
                secondary: formToggleVariantColors.secondary,
                accent: formToggleVariantColors.accent,
                success: formToggleVariantColors.success,
                danger: formToggleVariantColors.danger,
            },
            size: formToggleSizeClasses,
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    }
)
