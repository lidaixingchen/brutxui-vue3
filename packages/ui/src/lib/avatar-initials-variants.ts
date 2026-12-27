import { cva } from 'class-variance-authority'

// 两个全宽字各占半个内容框。彩色表情的字形可宽至约 1.5em，另为字距留出半格。
export const avatarInitialsVariants = cva('whitespace-nowrap leading-none', {
    variants: {
        emoji: {
            false: 'text-[length:min(var(--text-xl),calc(50cqi-var(--spacing)/2))]',
            true: 'text-[length:min(var(--text-xl),calc((100cqi-var(--spacing)/2)/3))]',
        },
    },
    defaultVariants: { emoji: false },
})
