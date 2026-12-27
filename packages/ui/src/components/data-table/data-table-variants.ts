import { cva } from 'class-variance-authority'

export const dataTableRootVariants = cva(
    [
        'w-full min-w-0 max-w-full border-3 border-brutal rounded-brutal',
        'bg-brutal-bg text-brutal-fg',
        'shadow-brutal-lg relative',
    ],
    {
        variants: {
            size: {
                sm: 'text-sm',
                default: 'text-base',
                lg: 'text-lg',
            },
        },
        defaultVariants: {
            size: 'default',
        },
    },
)

export const dataTableHeaderVariants = cva(
    [
        'border-b-3 border-brutal',
        'bg-brutal-muted',
        'font-black',
    ],
)

export const dataTableTitleVariants = cva(
    'text-3xl font-black tracking-tight break-words',
)

export const dataTableDescriptionVariants = cva(
    'mt-1 text-sm font-medium text-brutal-muted-foreground break-words',
)

/** 表头内容和虚拟行使用弹性布局，显式的左右对齐对应物理边。 */
export const dataTableColumnAlignmentVariants = cva('', {
    variants: {
        align: {
            start: 'text-start',
            left: '[justify-content:left]',
            center: 'justify-center',
            right: '[justify-content:right]',
        },
    },
    defaultVariants: { align: 'start' },
})

export const dataTableControlCellVariants = cva('w-9 px-1 py-3 text-center', {
    variants: {
        kind: {
            expand: '@sm/table-grid:w-10 @sm/table-grid:px-2',
            select: '@sm/table-grid:w-12 @sm/table-grid:px-4',
        },
        virtual: { true: 'flex items-center justify-center' },
    },
})

const columnSpacing = 'px-2 @sm/table-grid:px-4'

export const dataTableHeadVariants = cva(
    [
        columnSpacing,
        'py-3 text-start',
    ],
    {
        variants: {
            sortable: {
                true: 'cursor-pointer select-none hover:bg-brutal-accent-subtle active:bg-brutal-accent active:text-brutal-accent-foreground active:ring-2 active:ring-inset active:ring-brutal-ring',
                false: '',
            },
            align: {
                left: 'text-left',
                center: 'text-center',
                right: 'text-right',
            },
            fixed: {
                true: 'bg-brutal-muted',
                false: '',
            },
            active: {
                true: 'bg-brutal-accent text-brutal-accent-foreground hover:bg-brutal-accent',
                false: '',
            },
        },
        defaultVariants: {
            sortable: false,
            fixed: false,
            active: false,
        },
    },
)

export const dataTableRowVariants = cva(
    [
        'group/row transition-colors duration-150 motion-reduce:transition-none',
    ],
    {
        variants: {
            selected: {
                true: 'bg-brutal-primary text-brutal-primary-foreground hover:bg-brutal-primary/80',
                false: 'hover:bg-brutal-muted',
            },
            striped: {
                true: 'even:bg-brutal-muted/50 even:hover:bg-brutal-muted',
                current: 'bg-brutal-muted/50',
                false: '',
            },
        },
        defaultVariants: {
            selected: false,
            striped: true,
        },
    },
)

export const dataTableCellVariants = cva(
    [
        columnSpacing,
        'py-3',
    ],
    {
        variants: {
            align: {
                left: 'text-left',
                center: 'text-center',
                right: 'text-right',
            },
            size: {
                sm: 'py-2',
                default: 'py-3',
                lg: 'py-4',
            },
            dense: {
                true: '',
                false: '',
            },
            active: {
                true: 'bg-brutal-accent-subtle',
                false: '',
            },
        },
        compoundVariants: [
            // dense 覆盖 size 的 py-*：compoundVariants 的类恒在变体类之后输出，
            // cn() 的 tailwind-merge 按序保留最后一个 py-*，不依赖变体声明顺序
            { dense: true, class: 'py-1.5' },
        ],
        defaultVariants: {
            align: 'left',
            size: 'default',
            dense: false,
            active: false,
        },
    },
)

export const dataTableFixedCellVariants = cva(
    [
        'bg-brutal-bg group-hover/row:bg-brutal-muted',
    ],
    {
        variants: {
            active: {
                true: 'bg-brutal-accent-subtle group-hover/row:bg-brutal-accent-subtle',
                false: '',
            },
            selected: {
                true: 'bg-brutal-primary text-brutal-primary-foreground group-hover/row:bg-[color-mix(in_srgb,var(--brutal-primary)_80%,var(--brutal-bg))]',
                false: '',
            },
            striped: {
                true: 'bg-[color-mix(in_srgb,var(--brutal-muted)_50%,var(--brutal-bg))]',
                false: '',
            },
        },
        defaultVariants: {
            active: false,
            selected: false,
            striped: false,
        },
    },
)

export const dataTableToolbarVariants = cva(
    [
        'flex flex-wrap items-center justify-between gap-3 p-3',
        'border-b-3 border-brutal',
        'bg-brutal-bg',
    ],
)

export const dataTablePaginationVariants = cva(
    [
        '@container/table-pages flex flex-wrap items-center justify-between gap-3 p-3',
        'border-t-3 border-brutal',
        'bg-brutal-muted',
    ],
)

export const dataTableEmptyVariants = cva(
    [
        'flex flex-col items-center justify-center gap-3',
        'min-w-0 px-4 py-8',
        'text-brutal-fg',
        'border-t-3 border-brutal',
        /* 蓝图空状态：四角十字准星 + 网格底纹（工业仪器标定感，纯装饰层） */
        'hud-crosshairs bg-pattern-grid',
    ],
)

export const dataTableLoadingVariants = cva(
    [
        'absolute inset-0 flex items-center justify-center',
        'bg-brutal-bg',
        'z-sticky',
    ],
)
