import { cva } from 'class-variance-authority'

// 两个粗体宽字母连同扩展字距各预留 1.25em。彩色表情各占约 1.5em，另留半格间距。
export const avatarInitialsVariants = cva('whitespace-nowrap leading-none', {
    variants: {
        emoji: {
            false: 'text-[length:min(var(--text-xl),40cqi)]',
            true: 'text-[length:min(var(--text-xl),calc((100cqi-var(--spacing)/2)/3))]',
        },
    },
    defaultVariants: { emoji: false },
})
