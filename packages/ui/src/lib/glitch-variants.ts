export const glitchSpeedClasses = {
    slow: '[--glitch-duration:800ms]',
    medium: '[--glitch-duration:300ms]',
    fast: '[--glitch-duration:100ms]',
} as const

export const glitchDirectionClasses = {
    horizontal: 'glitch-horizontal',
    vertical: 'glitch-vertical',
    both: 'glitch-both',
} as const
