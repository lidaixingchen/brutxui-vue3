import { cva } from 'class-variance-authority';
import { collectionItemVariants } from '@/lib/collection-item-variants'
import { treeNodeBaseClasses } from '@/lib/tree-variants';

const dropEdge = 'relative before:pointer-events-none before:absolute before:inset-x-0 before:border-brutal-dashed'

export const treeItemVariants = cva(
    [
        ...treeNodeBaseClasses,
        collectionItemVariants({ variant: 'default' }),
    ],
    {
        variants: {
            draggable: { true: 'cursor-grab active:cursor-grabbing' },
            placement: {
                before: `${dropEdge} before:top-0 before:border-t-3`,
                after: `${dropEdge} before:bottom-0 before:border-b-3`,
                inner: 'border-brutal bg-brutal-overlay-subtle',
            },
            retry: {
                true: '@max-3xs/tree:flex-wrap @max-3xs/tree:[&>[data-tree-label]]:flex-[1_1_3ch]',
            },
        },
    },
);
