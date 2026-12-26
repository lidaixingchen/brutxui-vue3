export const brutalDestructiveTextClasses =
    '[--brutal-destructive-text-color-weight:35%] text-[color-mix(in_srgb,var(--brutal-destructive)_var(--brutal-destructive-text-color-weight),var(--brutal-fg))]'

export const inputErrorMessageClasses = [
    'mt-1 min-w-0 wrap-anywhere text-sm',
    brutalDestructiveTextClasses,
] as const

export const brutalDestructiveHoverTextClasses =
    '[--brutal-destructive-text-color-weight:35%] hover:text-[color-mix(in_srgb,var(--brutal-destructive)_var(--brutal-destructive-text-color-weight),var(--brutal-fg))]'

export const brutalSuccessTextClasses =
    '[--brutal-success-text-color-weight:35%] text-[color-mix(in_srgb,var(--brutal-success)_var(--brutal-success-text-color-weight),var(--brutal-fg))]'
