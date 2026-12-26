import type { ElementLabelAttributes } from '@/lib/field-attributes'

export interface VirtualScrollItem {
    id?: string | number
    [key: string]: unknown
}

export interface VirtualScrollProps<T = unknown> extends /* @vue-ignore */ ElementLabelAttributes {
    /** 数据列表 */
    items: T[]
    /** 返回条目的唯一稳定键；默认使用索引 */
    itemKey?: (item: T, index: number) => string | number
    /** 每项估算高度（像素） */
    itemHeight?: number
    /** 是否启用动态高度测量 */
    dynamicHeight?: boolean
    /** 尺寸变体；使用 'full' 时要求父容器提供确定高度（如 h-full/h-screen） */
    size?: 'sm' | 'default' | 'lg' | 'xl' | 'full'
    /** 列表项样式变体 */
    variant?: 'default' | 'striped' | 'bordered'
    /** 可视区域外预渲染的项目数量 */
    overscan?: number
    /** 滚动到底部检测阈值（像素） */
    scrollEndThreshold?: number
    /** 自定义类名 */
    class?: string
    /** 容器的角色 */
    role?: string
    /** 每个列表项的角色 */
    itemRole?: string
}

export interface VirtualScrollEmits {
    /** 滚动到底部时触发 */
    'scroll-end': []
    /** 滚动时触发 */
    scroll: [scrollTop: number]
}

export interface VirtualizerVirtualItem {
    key: string | number
    index: number
    size: number
    start: number
}

export interface VirtualizerInstance {
    getVirtualItems: () => VirtualizerVirtualItem[]
    getTotalSize: () => number
    scrollToIndex: (index: number) => void
    measure: () => void
    measureElement: (el: Element | null) => void
    resizeItem: (index: number, size: number) => void
}

