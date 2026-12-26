import { cva } from 'class-variance-authority'
import { collectionItemVariants } from '@/lib/collection-item-variants'

export const commandInputWrapperVariants = cva(
    [
        'flex h-12 shrink-0 items-center gap-3 px-4 @max-3xs/command:gap-1 @max-3xs/command:px-2',
        'border-b-3 border-brutal',
        'bg-brutal-bg text-brutal-fg',
        // 搜索栏紧贴面板的裁切边缘，焦点指示需完整绘制在栏内。
        'focus-within:ring-2 focus-within:ring-inset focus-within:ring-brutal-ring focus-within:ring-offset-2 focus-within:ring-offset-brutal-bg focus-within:outline-hidden',
        'forced-colors:focus-within:-outline-offset-4 forced-colors:focus-within:outline-[Highlight]',
    ]
)

export const commandItemVariants = cva(
    [
        'relative flex min-w-0 cursor-pointer items-center gap-3 px-3 py-2',
        '@max-3xs/command:gap-1 @max-3xs/command:px-1 has-[[data-slot=command-shortcut]]:flex-wrap',
        'text-sm font-semibold wrap-anywhere',
        // Reka 管理列表导航，共享行样式读取其当前项与焦点呈现状态
        'select-none',
        'border-3 border-transparent',
        collectionItemVariants(),
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
    ]
)
