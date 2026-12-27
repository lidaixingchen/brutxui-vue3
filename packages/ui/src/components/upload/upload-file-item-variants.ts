import { cva } from 'class-variance-authority'
import { panelContainerSize, queryContainerGrid } from '@/lib/container-classes'
import { FOCUS_RING_CLASSES } from '@/lib/utils'

export const uploadFileItemVariants = cva([
    queryContainerGrid,
    'max-w-full border-3 border-brutal rounded-brutal bg-brutal-bg',
    'transition-colors duration-200 motion-reduce:transition-none',
], {
    variants: {
        gallery: {
            true: 'w-40 overflow-hidden shadow-brutal-sm',
            false: 'p-3',
        },
        failed: { true: 'border-brutal-destructive' },
    },
})

export const uploadFileContentVariants = cva('@container/upload-item flex min-w-0', {
    variants: {
        gallery: {
            true: 'flex-col',
            false: [panelContainerSize, 'flex-wrap items-center gap-2'],
        },
    },
})

export const uploadPreviewVariants = cva('flex shrink-0 items-center justify-center overflow-hidden', {
    variants: {
        listType: {
            text: '',
            picture: 'size-12 rounded-brutal bg-brutal-muted',
            'picture-card': 'aspect-square w-full border-b-3 border-brutal bg-brutal-muted',
        },
    },
})

export const uploadFileInfoVariants = cva('min-w-0 wrap-anywhere', {
    variants: {
        gallery: {
            true: 'grow p-2',
            false: 'order-last w-full @sm/upload-item:order-none @sm/upload-item:flex-1',
        },
    },
})

export const uploadFileNameVariants = cva([
    FOCUS_RING_CLASSES, 'font-mono font-bold text-brutal-fg wrap-anywhere [unicode-bidi:plaintext]',
], {
    variants: { gallery: { true: 'text-sm focus-visible:ring-inset' } },
})

export const uploadActionVariants = cva('flex max-w-full flex-wrap items-center justify-end gap-2', {
    variants: {
        gallery: {
            true: 'border-t-3 border-brutal bg-brutal-muted p-2',
            false: 'ms-auto',
        },
    },
})
