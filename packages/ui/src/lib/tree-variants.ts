import type { NativeElementAttributes } from './native-element-attributes'

const INDENT_PER_DEPTH = 20
const INDENT_STEP_PERCENT = 4
const MAX_INDENT_SHARE = '25%'
export const BASE_INDENT_TREE_VIEW = 4
export const BASE_INDENT_TREE_SELECT = 8

export function treeIndentStyle(depth: number, base: number) {
    // 窄栏按行宽递进，宽栏保持固定步长；深层节点给名称和状态留出空间。
    const fluidIndent = `calc(${base}px + ${depth * INDENT_STEP_PERCENT}%)`
    return {
        paddingInlineStart: `min(${depth * INDENT_PER_DEPTH + base}px, clamp(${base}px, ${fluidIndent}, ${MAX_INDENT_SHARE}))`,
    }
}

export const treeNodeBaseClasses = [
    'flex items-center gap-2 px-2 py-1.5 cursor-pointer select-none',
    '@max-3xs/tree:gap-1 @max-3xs/tree:pe-0.5',
    'border-3 border-transparent rounded-brutal',
    'text-sm text-brutal-fg font-medium',
] as const

export const treeIconSlotClasses = 'size-4 shrink-0 @max-3xs/tree:size-3'
export const treeCheckClasses = 'size-full stroke-3'

export const treeChevronBaseClass = 'transition-transform duration-150 motion-reduce:transition-none'

export const treeChevronExpandedClass = 'rotate-90'
export const treeChevronRtlClass = 'rotate-180'

export const treeDecorationClasses = 'size-4 shrink-0 @max-3xs/tree:hidden'

export const treeLabelBaseClass = 'min-w-0 whitespace-normal wrap-anywhere'

export const treeLabelAttrs = { 'data-tree-label': '' } satisfies NativeElementAttributes
