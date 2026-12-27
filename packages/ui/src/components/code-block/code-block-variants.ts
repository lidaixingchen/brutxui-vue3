import { cva } from 'class-variance-authority'
import { queryContainerGrid } from '@/lib/container-classes'

export const CODE_BLOCK_LINE_HEIGHT_REM = 1.4875

// 根容器不设背景：头部（bg-brutal-muted）与正文（bg-brutal-bg）完整铺满容器内部，
// 根上的背景永不可见且易与正文变体漏改导致配色不一致，交由子层各自声明。
export const codeBlockRootVariants = cva(
    [queryContainerGrid, 'border-3 border-brutal text-brutal-fg rounded-brutal shadow-brutal overflow-hidden']
)

export const codeBlockHeaderVariants = cva(
    'bg-brutal-muted border-b-3 border-brutal flex flex-wrap justify-between items-center gap-x-3 gap-y-2 px-2 py-2 @xs/code-block:px-4 text-xs font-black select-none'
)

export const codeBlockHeaderMetadataVariants = cva(
    'flex min-w-0 max-w-full flex-auto flex-wrap items-center gap-x-2 gap-y-1'
)

export const codeBlockFilenameVariants = cva(
    'min-w-0 max-w-full wrap-anywhere leading-relaxed text-brutal-fg font-black'
)

export const codeBlockLanguageVariants = cva(
    'max-w-full wrap-anywhere bg-brutal-accent text-brutal-accent-foreground border-3 border-brutal rounded-brutal px-1.5 py-0.5 text-xs uppercase font-black tracking-wider'
)

export const codeBlockBodyVariants = cva(
    'relative flex items-stretch p-2 @xs/code-block:p-4 overflow-x-auto text-sm font-mono bg-brutal-bg'
)

// 行号列位于 overflow-x-auto 的正文容器内：sticky left-0 使超宽代码横向滚动时行号仍贴左可见，
// 配同底色与 z-index 防止代码从下方透出；显式声明 font-mono，不依赖正文继承（独立使用也不丢对齐）。
export const codeBlockLineNumbersVariants = cva(
    'sticky left-0 z-10 bg-brutal-bg flex flex-col text-right font-mono text-brutal-fg select-none pr-2 mr-2 @xs/code-block:pr-4 @xs/code-block:mr-4 border-r-3 border-brutal font-bold'
)

export const codeBlockCopyButtonVariants = cva(
    // 窄化 overlay 竞争类：bg/shadow/transition/hover 交还 CopyToClipboard variants 按状态接管，
    // 只保留尺寸/文字/边框，避免 twMerge 击穿 copied/failed 的 bg-brutal-success/destructive、
    // shadow-none 与 transition-none
    'ms-auto h-auto min-h-8 max-w-full grow shrink-0 wrap-anywhere px-1.5 py-1 text-xs tracking-normal border-3 border-brutal @xs/code-block:px-2 @xs/code-block:tracking-wide'
)
