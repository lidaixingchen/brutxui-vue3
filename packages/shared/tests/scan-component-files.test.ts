import { describe, expect, it, vi } from 'vitest';
import { createComponentModuleResolver } from '../src/scan-component-files.js';

vi.mock('node:path', async (importOriginal) => {
    const { win32 } = await importOriginal<typeof import('node:path')>();
    const rootsVisited = new Set<string>();
    return {
        default: {
            ...win32,
            dirname(filename: string) {
                const parent = win32.dirname(filename);
                if (parent === filename) {
                    if (rootsVisited.has(parent)) throw new Error('Cannot advance beyond the volume root');
                    rootsVisited.add(parent);
                }
                return parent;
            },
        },
    };
});

describe('createComponentModuleResolver 的 Windows 路径', () => {
    it('报告跨卷目录并终止根目录推导', () => {
        const directories = {
            componentsDir: 'C:/workspace/src/components',
            composablesDir: 'D:/shared/composables',
            directivesDir: 'C:/workspace/src/directives',
            libDir: 'C:/workspace/src/lib',
        };

        expect(() => createComponentModuleResolver(directories))
            .toThrow('Component source directories must share a filesystem root');
    });
});
