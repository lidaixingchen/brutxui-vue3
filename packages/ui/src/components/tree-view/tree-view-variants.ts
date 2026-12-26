import { cva } from 'class-variance-authority';
import { collectionItemVariants } from '@/lib/collection-item-variants'
import { treeNodeBaseClasses } from '@/lib/tree-variants';

export const treeItemVariants = cva(
    [
        ...treeNodeBaseClasses,
        collectionItemVariants({ variant: 'default' }),
    ],
    {
        variants: {
            retry: {
                true: '@max-3xs/tree:flex-wrap @max-3xs/tree:[&>[data-tree-label]]:flex-[1_1_3ch]',
            },
        },
    },
);
