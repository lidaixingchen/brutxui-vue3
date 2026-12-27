import { cva } from 'class-variance-authority'

/** 图形在窄容器中等比缩小，交互由宿主元素处理。 */
export const brutalShapeVariants = cva(['h-auto max-w-full shrink-0 pointer-events-none', 'forced-colors:fill-[Canvas] forced-colors:stroke-[CanvasText]'], {
    variants: {},
    defaultVariants: {},
})
