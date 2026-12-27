import { cva } from 'class-variance-authority'

/** 主题未指定边框宽度时的标准线宽。 */
export const DEFAULT_THICKNESS = '3px'

const separatorStroke = 'forced-colors:border-solid forced-colors:border-brutal-fg'
const separatorColorVariants = {
    default: 'bg-brutal-fg',
    primary: '[--sep-primary-weight:55%] bg-[color-mix(in_srgb,var(--brutal-primary)_var(--sep-primary-weight),var(--brutal-fg))]',
    muted: 'bg-brutal-muted-foreground',
}

const separatorSizeVariants = {
    sm: '[--sep-thickness:2px]',
    default: '[--sep-thickness:var(--brutal-border-width,3px)]',
    lg: '[--sep-thickness:5px]',
}

const separatorDimensions = {
    horizontal: 'h-[var(--sep-thickness,3px)] forced-colors:[border-top-width:var(--sep-thickness)]',
    vertical: 'w-[var(--sep-thickness,3px)] forced-colors:[border-left-width:var(--sep-thickness)]',
}

export const separatorVariants = cva(['shrink-0', separatorStroke], {
    variants: {
        variant: separatorColorVariants,
        size: separatorSizeVariants,
        orientation: {
            horizontal: [separatorDimensions.horizontal, 'w-full'],
            vertical: [separatorDimensions.vertical, 'h-full'],
        },
    },
    defaultVariants: {
        variant: 'default',
        size: 'default',
        orientation: 'horizontal',
    },
})

export const separatorLineVariants = cva(['flex-1', separatorStroke], {
    variants: {
        variant: separatorColorVariants,
        size: separatorSizeVariants,
        orientation: {
            horizontal: [separatorDimensions.horizontal, 'min-w-2'],
            vertical: [separatorDimensions.vertical, 'basis-3'],
        },
    },
    defaultVariants: {
        variant: 'default',
        size: 'default',
        orientation: 'horizontal',
    },
})

export const labelledSeparatorVariants = cva('flex min-w-0 items-center justify-center', {
    variants: {
        orientation: {
            horizontal: 'w-full gap-2',
            vertical: 'h-full min-h-0 w-fit max-w-full flex-col gap-0.5',
        },
    },
})

export const separatorLabelVariants = cva('min-w-0 text-center wrap-anywhere', {
    variants: {
        orientation: {
            horizontal: 'max-w-2/3',
            vertical: 'max-w-full shrink-0',
        },
    },
})
