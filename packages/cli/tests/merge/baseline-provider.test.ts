import { describe, expect, it, vi } from 'vitest';
import path from 'path';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../src/lib/constants.js';
import { MemoryFileSystemAdapter } from '../../src/lib/fs/memory-fs.js';
import { ProjectContext } from '../../src/lib/project-context.js';
import { BaselineProvider } from '../../src/lib/merge/baseline-provider.js';
import type { BrutalistConfig, RegistryItem } from '../../src/lib/types.js';

describe('BaselineProvider', () => {
    const projectCwd = process.platform === 'win32' ? 'C:/workspace/test-app' : '/workspace/test-app';

    const sampleConfig: BrutalistConfig = {
        $schema: SCHEMA_URL,
        $version: CURRENT_CONFIG_VERSION,
        style: 'brutalism',
        tailwind: {
            config: 'tailwind.config.js',
            css: 'src/assets/main.css',
        },
        aliases: {
            components: '~/custom-components',
            utils: '~/shared/utils',
            composables: '~/shared/composables',
        },
    };

    const mockButtonRegistryItem: RegistryItem = {
        name: 'button',
        type: 'registry:ui',
        title: 'Button',
        description: 'Button component',
        dependencies: [],
        registryDependencies: [],
        tailwind: {},
        cssVars: {},
        integrity: 'sha256-mock',
        files: [
            {
                path: 'components/ui/button/Button.vue',
                type: 'registry:ui',
                content: '<script setup>\nimport { cn } from "@/lib/utils";\n</script>',
            },
            {
                path: 'components/ui/button/index.ts',
                type: 'registry:ui',
                content: 'export { default as Button } from "@/components/Button.vue";',
            },
        ],
    };

    it('returns fallback-diff when manifest or version does not exist', async () => {
        const fs = new MemoryFileSystemAdapter({
            [path.join(projectCwd, 'components.json')]: JSON.stringify(sampleConfig),
        });

        const ctx = await ProjectContext.loadUninitialized(projectCwd, { fs, configOverride: sampleConfig });
        const provider = new BaselineProvider({ fs });

        const result = await provider.getComponentBaseline(ctx, 'button');
        expect(result.status).toBe('fallback-diff');
        expect(result.files.size).toBe(0);
    });

    it.each([
        {
            name: 'replays the recorded import mappings in memory',
            integrity: mockButtonRegistryItem.integrity,
            expectedStatus: 'ready',
        },
        {
            name: 'returns fallback-diff and preserves local state when integrity differs',
            integrity: 'sha256-different-content',
            expectedStatus: 'fallback-diff',
        },
    ])('$name', async ({ integrity, expectedStatus }) => {
        const manifestContent = {
            version: 1,
            components: {
                button: {
                    name: 'button',
                    version: '0.10.0',
                    registrySource: 'official',
                    integrity,
                    installedAt: '2026-08-20T00:00:00.000Z',
                    files: ['src/components/ui/button/Button.vue', 'src/components/ui/button/index.ts'],
                    dependencies: [],
                    registryDependencies: [],
                },
            },
        };

        const fs = new MemoryFileSystemAdapter({
            [path.join(projectCwd, 'components.json')]: JSON.stringify(sampleConfig),
        });
        const ctx = await ProjectContext.load(projectCwd, { fs });
        manifestContent.components.button.files = await Promise.all(mockButtonRegistryItem.files.map(async file =>
            ctx.toRelativePosixPath(await ctx.resolveTargetPath(file.path))
        ));
        const [button, index] = manifestContent.components.button.files;
        await fs.writeJson(path.join(projectCwd, '.brutx/manifest.json'), {
            ...manifestContent,
            components: {
                button: {
                    ...manifestContent.components.button,
                    baselineProjections: {
                        [button]: { registryPath: mockButtonRegistryItem.files[0].path, imports: { '@/lib/utils': '#previous/utils' } },
                        [index]: { registryPath: mockButtonRegistryItem.files[1].path, imports: { '@/components/Button.vue': '#previous/Button.vue' } },
                    },
                },
            },
        });
        const mockFetcher = async () => mockButtonRegistryItem;
        const provider = new BaselineProvider({ fs, itemFetcher: mockFetcher });

        const result = await provider.getComponentBaseline(ctx, 'button');
        expect(result.status).toBe(expectedStatus);
        expect(result.version).toBe('0.10.0');

        if (expectedStatus === 'fallback-diff') {
            expect(result.files.size).toBe(0);
            expect(result.message).toContain('integrity mismatch');
            expect(await fs.pathExists(path.join(projectCwd, '.brutx/baselines/button'))).toBe(false);
            return;
        }

        expect([...result.files.keys()]).toEqual([button, index]);

        const projectedButton = result.files.get(button)!;
        expect(projectedButton).toContain('import { cn } from "#previous/utils";');
        expect(projectedButton).not.toContain('@/lib/utils');
    });

    it('reports malformed registry source and recovers only valid sibling files', async () => {
        const [button, index] = mockButtonRegistryItem.files;
        const item: RegistryItem = {
            ...mockButtonRegistryItem,
            files: [
                { ...button, content: '<script setup lang="ts">import { cn } from "@/lib/utils"; const value = ;</script>' },
                index,
                { path: 'components/ui/button/badge.svg', type: 'registry:ui', content: '<svg viewBox="0 0 1 1" />' },
            ],
        };
        const fs = new MemoryFileSystemAdapter();
        const ctx = await ProjectContext.loadUninitialized(projectCwd, { fs, configOverride: sampleConfig });
        const [buttonPath, indexPath, assetPath] = await Promise.all(item.files.map(async file =>
            ctx.toRelativePosixPath(await ctx.resolveTargetPath(file.path))
        ));
        const provider = new BaselineProvider({ fs, itemFetcher: async () => item });

        const result = await provider.getComponentBaseline(ctx, item.name, {
            installedManifest: {
                version: 1,
                components: {
                    [item.name]: {
                        name: item.name,
                        integrity: item.integrity,
                        registrySource: 'official',
                        installedAt: '2026-08-20T00:00:00.000Z',
                        files: [buttonPath, indexPath, assetPath],
                        dependencies: [],
                        registryDependencies: [],
                        examples: [],
                        baselineProjections: {
                            [buttonPath]: { registryPath: button.path, imports: { '@/lib/utils': '#previous/utils' } },
                            [indexPath]: { registryPath: index.path, imports: { '@/components/Button.vue': './Button.vue' } },
                            [assetPath]: { registryPath: item.files[2].path },
                        },
                    },
                },
            },
        });

        expect(result.status).toBe('fallback-diff');
        expect(result.fileErrors?.get(buttonPath)).toContain('TS_SYNTAX_ERROR_1109');
        expect([...result.files.keys()]).toEqual([indexPath, assetPath]);
        expect(result.files.get(indexPath)).toContain('from "./Button.vue"');
        expect(result.files.get(assetPath)).toBe(item.files[2].content);
        expect(result.recovery?.files.map(file => file.relativePath)).toEqual([indexPath, assetPath]);
    });

    it('requires a template projection when the same import appears in a script', async () => {
        const registryPath = mockButtonRegistryItem.files[0].path;
        const specifier = '@/assets/icon.svg';
        const content = `<script setup>import icon from '${specifier}'</script>\n<template><img src="${specifier}" /></template>`;
        const item = { ...mockButtonRegistryItem, files: [{ path: registryPath, type: 'registry:ui' as const, content }] };
        const fs = new MemoryFileSystemAdapter();
        const ctx = await ProjectContext.loadUninitialized(projectCwd, { fs, configOverride: sampleConfig });
        const relativePath = ctx.toRelativePosixPath(await ctx.resolveTargetPath(registryPath));
        const entry = {
            name: item.name,
            registrySource: 'official',
            integrity: item.integrity,
            installedAt: '2026-08-20T00:00:00.000Z',
            files: [relativePath],
            dependencies: [],
            registryDependencies: [],
            examples: [],
            baselineProjections: {
                [relativePath]: { registryPath, imports: { [specifier]: '#icons/icon.svg' } },
            },
        };
        const provider = new BaselineProvider({ fs, itemFetcher: async () => item });
        const getBaseline = () => provider.getComponentBaseline(ctx, item.name, {
            installedManifest: { version: 1, components: { [item.name]: entry } },
        });

        const missingTemplate = await getBaseline();
        expect(missingTemplate.status).toBe('fallback-diff');
        expect(missingTemplate.fileErrors?.get(relativePath)).toContain(`No installed import recorded for "${specifier}"`);

        entry.baselineProjections[relativePath].imports[`template:${specifier}`] = './icon.svg';
        const complete = await getBaseline();
        expect(complete.status).toBe('ready');
        expect(complete.files.get(relativePath)).toContain("import icon from '#icons/icon.svg'");
        expect(complete.files.get(relativePath)).toContain('src="./icon.svg"');
    });

    it('gracefully degrades to fallback-diff if fetcher throws', async () => {
        const manifestContent = {
            version: 1,
            components: {
                button: {
                    name: 'button',
                    version: '0.10.0',
                    registrySource: 'offline-source',
                    integrity: 'sha256-mock-integrity',
                    installedAt: '2026-08-20T00:00:00.000Z',
                    files: ['Button.vue'],
                    baselineProjections: { 'Button.vue': { registryPath: mockButtonRegistryItem.files[0].path } },
                    dependencies: [],
                    registryDependencies: [],
                },
            },
        };

        const fs = new MemoryFileSystemAdapter({
            [path.join(projectCwd, 'components.json')]: JSON.stringify(sampleConfig),
            [path.join(projectCwd, '.brutx/manifest.json')]: JSON.stringify(manifestContent),
        });

        const ctx = await ProjectContext.load(projectCwd, { fs });
        const throwingFetcher = vi.fn(async () => {
            throw new Error('Network unreachable');
        });
        const provider = new BaselineProvider({ fs, itemFetcher: throwingFetcher });

        const result = await provider.getComponentBaseline(ctx, 'button');
        expect(result.status).toBe('fallback-diff');
        expect(result.files.size).toBe(0);
        expect(throwingFetcher).toHaveBeenCalledExactlyOnceWith('button', 'offline-source', true, fs);
    });

    it('restores duplicate basenames by their recorded registry paths', async () => {
        const installedSource = 'https://example.test/registry/v1.0.0';
        const oldItem: RegistryItem = {
            ...mockButtonRegistryItem,
            name: 'widget',
            integrity: 'sha256-widget-v1',
            files: [
                { path: 'components/ui/widget/a/index.ts', type: 'registry:ui', content: 'export const a = "v1-a";\n' },
                { path: 'components/ui/widget/b/index.ts', type: 'registry:ui', content: 'export const b = "v1-b";\n' },
            ],
        };
        const fs = new MemoryFileSystemAdapter({
            [path.join(projectCwd, 'components.json')]: JSON.stringify(sampleConfig),
            [path.join(projectCwd, '.brutx/baselines/widget/index.ts')]: 'export const b = "v1-b";\n',
        });
        const ctx = await ProjectContext.loadUninitialized(projectCwd, { fs, configOverride: sampleConfig });
        const fileA = ctx.toRelativePosixPath(await ctx.resolveTargetPath('components/ui/widget/a/index.ts'));
        const fileB = ctx.toRelativePosixPath(await ctx.resolveTargetPath('components/ui/widget/b/index.ts'));
        await fs.writeJson(path.join(projectCwd, '.brutx/manifest.json'), {
            version: 1,
            components: {
                widget: {
                    name: 'widget',
                    version: '1.0.0',
                    registrySource: installedSource,
                    integrity: oldItem.integrity,
                    installedAt: '2026-08-20T00:00:00.000Z',
                    files: [fileA, fileB],
                    dependencies: [],
                    registryDependencies: [],
                    baselines: { 'index.ts': '.brutx/baselines/widget/index.ts' },
                    baselineProjections: {
                        [fileA]: { registryPath: oldItem.files[0].path },
                        [fileB]: { registryPath: oldItem.files[1].path },
                    },
                },
            },
        });
        const fetcher = vi.fn(async () => oldItem);
        const provider = new BaselineProvider({ fs, itemFetcher: fetcher });

        const result = await provider.getComponentBaseline(ctx, 'widget', { registrySource: 'new-source' });

        expect(fetcher).toHaveBeenCalledExactlyOnceWith('widget', installedSource, true, fs);
        expect(result.status).toBe('ready');
        expect(result.files.get(fileA)).toBe('export const a = "v1-a";\n');
        expect(result.files.get(fileB)).toBe('export const b = "v1-b";\n');

        expect(result.recovery?.files).toEqual([
            { relativePath: fileA, content: oldItem.files[0].content },
            { relativePath: fileB, content: oldItem.files[1].content },
        ]);
        const manifest = await fs.readJson(path.join(projectCwd, '.brutx/manifest.json'));
        expect(manifest.components.widget.baselines).toEqual({ 'index.ts': '.brutx/baselines/widget/index.ts' });
        expect(await fs.pathExists(path.join(projectCwd, '.brutx/baselines/widget', fileA))).toBe(false);
        manifest.components.widget.files = [fileA];
        delete manifest.components.widget.baselineProjections;
        await fs.writeJson(path.join(projectCwd, '.brutx/manifest.json'), manifest);
        fetcher.mockClear();
        const unproven = await provider.getComponentBaseline(ctx, 'widget');
        expect(unproven.status).toBe('fallback-diff');
        expect(unproven.projectPaths).toEqual(new Set([fileA]));
        expect(unproven.files.size).toBe(0);
        expect(unproven.fileErrors?.get(fileA)).toContain('No installed registry projection');
        expect(fetcher).not.toHaveBeenCalled();
    });
});
