import { describe, expect, it } from 'vitest';
import type { MergedRegistryEntry } from 'brutx-shared-vue';
import type { ComponentExportProjection } from 'brutx-shared-vue/api-contract';
import { MemoryFileSystemAdapter } from '../../src/fs/memory-fs.js';
import { CacheManager } from '../../src/compiler/cache-manager.js';
import type { CompilerPaths } from '../../src/compiler/types.js';

describe('CacheManager', () => {
    const paths: CompilerPaths = {
        componentsDir: '/src/components',
        composablesDir: '/src/composables',
        localesDir: '/src/locales',
        libDir: '/src/lib',
        directivesDir: '/src/directives',
        manifestPath: '/registry-manifest.json',
        outputDir: '/registry',
    };

    const mockMeta: MergedRegistryEntry = {
        name: 'button',
        title: 'Button',
        titleZh: '按钮',
        description: 'Button component',
        category: 'action',
        kind: 'component',
        files: ['Button.vue'],
        composables: ['useLocale.ts'],
        directives: [],
        lib: ['utils.ts'],
        dependencies: [],
        examples: [],
    };

    const publicProjection: ComponentExportProjection = {
        componentId: 'button',
        exports: [
            { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
        ],
    };

    it('computes deterministic source hash and detects source changes', async () => {
        const fs = new MemoryFileSystemAdapter({
            '/src/components/button/Button.vue': '<template><button /></template>',
            '/src/composables/useLocale.ts': 'export const useLocale = () => {};',
            '/src/lib/utils.ts': 'export const cn = () => {};',
        });

        const cacheManager = new CacheManager(fs, '/cache.json');
        const hash1 = await cacheManager.computeSourceHash(
            'button',
            { files: ['Button.vue'], composables: ['useLocale.ts'] },
            mockMeta,
            { theme: 'brutalist' },
            { '--radius': '0px' },
            paths,
            undefined,
            { publicProjection },
        );

        // 相同输入产生相同 hash
        const hash2 = await cacheManager.computeSourceHash(
            'button',
            { files: ['Button.vue'], composables: ['useLocale.ts'] },
            mockMeta,
            { theme: 'brutalist' },
            { '--radius': '0px' },
            paths,
            undefined,
            { publicProjection },
        );
        expect(hash1).toBe(hash2);

        // 源码修改后产生新 hash
        await fs.writeFile('/src/components/button/Button.vue', '<template><button class="new" /></template>');
        const hash3 = await cacheManager.computeSourceHash(
            'button',
            { files: ['Button.vue'], composables: ['useLocale.ts'] },
            mockMeta,
            { theme: 'brutalist' },
            { '--radius': '0px' },
            paths,
            undefined,
            { publicProjection },
        );
        expect(hash3).not.toBe(hash1);
    });

    it('loads cache records and treats an absent record as empty', async () => {
        const fs = new MemoryFileSystemAdapter();
        const cacheManager = new CacheManager(fs, '/.cache.json');

        expect(await cacheManager.loadCache()).toEqual({});

        await fs.writeJson('/.cache.json', { button: 'hash123', dialog: 'hash456' });
        expect(await cacheManager.loadCache()).toEqual({ button: 'hash123', dialog: 'hash456' });
    });

    it('loads string records from the input cache and treats unreadable records as empty', async () => {
        const fs = new MemoryFileSystemAdapter();
        const cachePath = '/.cache.json';
        const cacheManager = new CacheManager(fs, cachePath);

        await fs.writeFile(cachePath, '{');
        expect(await cacheManager.loadCache()).toEqual({});

        await fs.writeJson(cachePath, ['hash123']);
        expect(await cacheManager.loadCache()).toEqual({});

        await fs.writeJson(cachePath, { button: 'hash123', dialog: null });
        expect(await cacheManager.loadCache()).toEqual({ button: 'hash123' });
    });
});
