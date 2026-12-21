const INDENT_PER_DEPTH = 20
const MAX_INDENT_SHARE = '25%'
export const BASE_INDENT_TREE_VIEW = 4
export const BASE_INDENT_TREE_SELECT = 8

export function treeIndentStyle(depth: number, base: number) {
    return {
        paddingInlineStart: `min(${depth * INDENT_PER_DEPTH + base}px, max(${base}px, ${MAX_INDENT_SHARE}))`,
    }
}

export const treeNodeBaseClasses = [
    'flex items-center gap-2 px-2 py-1.5 cursor-pointer select-none',
    'border-3 border-transparent rounded-brutal',
    'text-sm text-brutal-fg font-medium',
] as const

export const treeChevronBaseClass = 'flex-shrink-0 transition-transform duration-150 motion-reduce:transition-none'

export const treeChevronExpandedClass = 'rotate-90'
export const treeChevronRtlClass = 'rotate-180'

export const treeLabelBaseClass = 'min-w-0 whitespace-normal wrap-anywhere'
