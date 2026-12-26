import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

// 部分触控浏览器点击按钮时会保留原焦点，弹层打开前需明确记录返回位置。
export function focusDemoTrigger(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) {
        event.currentTarget.focus({ preventScroll: true })
    }
}
