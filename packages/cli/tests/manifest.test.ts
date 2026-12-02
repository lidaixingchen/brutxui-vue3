import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import type { RegistryItem } from '../src/lib/types.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { FileTransaction } from '../src/lib/file-transaction.js';
import {
    getBaselineRelativePath,
    getManifestPath,
    readManifest,
    removeInstalledComponents,
    updateInstalledComponents,
} from '../src/lib/manifest.js';

function makeRegistryItem(name: string): RegistryItem {
    return {
        name,
        type: 'registry:ui',
        title: name,
        description: `${name} component`,
        category: 'action',
        examples: [`${name}-demo`],
        dependencies: ['vue', 'reka-ui'],
        registryDependencies: ['primitive'],
        files: [
            {
                path: `components/${name}/${name}.vue`,
                content: '<template><div /></template>',
                type: 'registry:ui',
            },
        ],
        tailwind: {},
        cssVars: {},
        integrity: `sha256-${name}`,
        status: 'legacy',
        replacement: `${name}-next`,
    };
}

describe('install manifest helpers', () => {
    let tmpDir: string;

    beforeEach(async () => {
        tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-manifest-'));
    });

    afterEach(async () => {
        await fs.remove(tmpDir);
    });

    it('writes installed component metadata with portable project-relative paths', async () => {
        await updateInstalledComponents(tmpDir, [
            {
                item: makeRegistryItem('button'),
                registrySource: 'https://example.test/registry',
                files: [
                    path.join(tmpDir, 'src', 'components', 'button', 'Button.vue'),
                    path.join(tmpDir, 'src', 'components', 'button', 'button-variants.ts'),
                ],
            },
        ]);

        const manifest = await readManifest(tmpDir);

        expect(manifest).not.toBeNull();
        expect(manifest?.version).toBe(1);
        expect(manifest?.components.button).toMatchObject({
            name: 'button',
            registrySource: 'https://example.test/registry',
            integrity: 'sha256-button',
            dependencies: ['reka-ui', 'vue'],
            registryDependencies: ['primitive'],
            category: 'action',
            examples: ['button-demo'],
            status: 'legacy',
            replacement: 'button-next',
        });
        expect(manifest?.components.button.files).toEqual([
            'src/components/button/Button.vue',
            'src/components/button/button-variants.ts',
        ]);
        expect(await fs.pathExists(getManifestPath(tmpDir))).toBe(true);
    });

    it('distinguishes recorded installed contents from unavailable owned paths', async () => {
        const item = makeRegistryItem('card');
        const installed = 'src/components/card/main.vue';
        const missing = 'src/components/card/companion.vue';
        const unowned = 'src/custom.vue';
        const manifestPath = getManifestPath(tmpDir);
        await fs.outputJson(manifestPath, {
            version: 1,
            components: {
                card: {
                    name: item.name,
                    registrySource: 'https://example.test/registry',
                    integrity: item.integrity,
                    installedAt: new Date().toISOString(),
                    files: [installed, missing],
                    dependencies: [],
                    registryDependencies: [],
                    installedFiles: { [installed]: 'snapshot', [unowned]: 'snapshot' },
                },
            },
        });

        const entry = (await readManifest(tmpDir))!.components.card;
        expect(entry.installedFiles).toEqual({ [installed]: 'snapshot', [missing]: 'unavailable' });
        expect(Object.hasOwn(entry.installedFiles!, unowned)).toBe(false);
    });

    it('requires a content source for a newly applied file', async () => {
        const relativePath = 'src/components/card/main.vue';
        const entry = {
            item: makeRegistryItem('card'),
            registrySource: 'https://example.test/registry',
            files: [path.join(tmpDir, relativePath)],
        };
        await expect(updateInstalledComponents(tmpDir, [entry], { installedFileContents: new Map() }))
            .rejects.toThrow(`No installed contents recorded for ${relativePath}`);
        expect(await readManifest(tmpDir)).toBeNull();

        await updateInstalledComponents(tmpDir, [entry]);
        const before = await readManifest(tmpDir);
        expect(before?.components.card.installedFiles).toEqual({ [relativePath]: 'unavailable' });
        await expect(updateInstalledComponents(tmpDir, [{
            ...entry,
            refreshedBaselinePaths: new Set([relativePath]),
        }], { installedFileContents: new Map() })).rejects.toThrow(`No installed contents recorded for ${relativePath}`);
        expect(await readManifest(tmpDir)).toEqual(before);
    });

    it('removes component entries without deleting the manifest file', async () => {
        await updateInstalledComponents(tmpDir, [
            {
                item: makeRegistryItem('button'),
                registrySource: 'https://example.test/registry',
                files: [path.join(tmpDir, 'src', 'components', 'button', 'Button.vue')],
            },
            {
                item: makeRegistryItem('card'),
                registrySource: 'https://example.test/registry',
                files: [path.join(tmpDir, 'src', 'components', 'card', 'Card.vue')],
            },
        ]);

        await removeInstalledComponents(tmpDir, ['button']);
        const manifest = await readManifest(tmpDir);

        expect(manifest?.components.button).toBeUndefined();
        expect(manifest?.components.card).toBeDefined();
        expect(await fs.pathExists(getManifestPath(tmpDir))).toBe(true);
    });

    it.each(['commit', 'rollback'] as const)('preserves a concurrent component registration after baseline recovery %s', async (outcome) => {
        const project = process.platform === 'win32' ? 'C:/workspace/test-app' : '/workspace/test-app';
        const adapter = new MemoryFileSystemAdapter();
        await adapter.ensureDir(project);
        const registrySource = 'https://example.test/registry';
        const source = 'src/components/button/Button.vue';
        const content = '<template><button /></template>';
        await updateInstalledComponents(project, [{
            item: makeRegistryItem('button'),
            files: [path.join(project, source)],
            registrySource,
        }], {}, adapter);
        const button = (await readManifest(project, adapter))!.components.button;
        const transaction = new FileTransaction(adapter, project);
        const baselineWritten = Promise.withResolvers<void>();
        const resumeRecovery = Promise.withResolvers<void>();
        const writeFile = transaction.writeFile.bind(transaction);
        transaction.writeFile = async (...args) => {
            await writeFile(...args);
            baselineWritten.resolve();
            await resumeRecovery.promise;
        };
        const recovering = updateInstalledComponents(project, [], {
            transaction,
            baselineRecoveries: [{ componentName: button.name, installedAt: button.installedAt, files: [{ relativePath: source, content }] }],
        }, adapter);
        await baselineWritten.promise;
        let registered = false;
        const registration = updateInstalledComponents(project, [{
            item: makeRegistryItem('badge'),
            files: [path.join(project, 'src/components/badge/Badge.vue')],
            registrySource,
        }], {}, adapter).then(() => { registered = true; });
        await new Promise<void>(resolve => setImmediate(resolve));
        const registeredDuringRecovery = registered;
        resumeRecovery.resolve();
        await recovering;
        await transaction[outcome]();
        await registration;

        expect(registeredDuringRecovery).toBe(false);
        const manifest = (await readManifest(project, adapter))!;
        expect(manifest.components.badge).toBeDefined();
        const baseline = getBaselineRelativePath(button.name, source);
        expect(manifest.components.button.baselines?.[source]).toBe(outcome === 'commit' ? baseline : undefined);
        expect(await adapter.pathExists(path.join(project, baseline))).toBe(outcome === 'commit');
    });

    it('persists the version field when provided', async () => {
        await updateInstalledComponents(tmpDir, [
            {
                item: makeRegistryItem('button'),
                registrySource: 'https://example.test/registry',
                files: [path.join(tmpDir, 'src', 'components', 'button', 'Button.vue')],
                version: 'v1.2.0',
            },
        ]);

        const manifest = await readManifest(tmpDir);

        expect(manifest?.components.button.version).toBe('v1.2.0');
    });

    it('changes installation identity when replacing an entry in the same millisecond', async () => {
        const instant = Date.parse('2026-08-20T00:00:00.000Z');
        const clock = vi.spyOn(Date, 'now').mockReturnValue(instant);
        const registration = [{
            item: makeRegistryItem('button'),
            registrySource: 'https://example.test/registry',
            files: [path.join(tmpDir, 'Button.vue')],
        }];
        try {
            await updateInstalledComponents(tmpDir, registration);
            const previous = (await readManifest(tmpDir))?.components.button.installedAt;
            await updateInstalledComponents(tmpDir, registration);
            const current = (await readManifest(tmpDir))?.components.button.installedAt;
            expect(Date.parse(current!)).toBeGreaterThan(Date.parse(previous!));
        } finally {
            clock.mockRestore();
        }
    });

    it('omits the version field when not provided (treated as "latest" by add command)', async () => {
        await updateInstalledComponents(tmpDir, [
            {
                item: makeRegistryItem('button'),
                registrySource: 'https://example.test/registry',
                files: [path.join(tmpDir, 'src', 'components', 'button', 'Button.vue')],
            },
        ]);

        const manifest = await readManifest(tmpDir);

        expect(manifest?.components.button.version).toBeUndefined();
    });

    it('rejects an empty-string version field when reading manifest from disk', async () => {
        const manifestPath = getManifestPath(tmpDir);
        await fs.ensureDir(path.dirname(manifestPath));
        await fs.writeJson(manifestPath, {
            version: 1,
            components: {
                button: {
                    name: 'button',
                    registrySource: 'https://example.test/registry',
                    integrity: 'sha256-button',
                    version: '',
                    installedAt: '2026-07-13T00:00:00.000Z',
                    files: ['src/components/button/Button.vue'],
                    dependencies: [],
                    registryDependencies: [],
                    examples: [],
                },
            },
        });

        await expect(readManifest(tmpDir)).rejects.toThrow('"version" must be a non-empty string when provided');
    });

    it('round-trips an existing version field when re-writing the manifest', async () => {
        const manifestPath = getManifestPath(tmpDir);
        await fs.ensureDir(path.dirname(manifestPath));
        await fs.writeJson(manifestPath, {
            version: 1,
            components: {
                button: {
                    name: 'button',
                    registrySource: 'https://example.test/registry',
                    integrity: 'sha256-button',
                    version: 'v0.9.0',
                    installedAt: '2026-07-13T00:00:00.000Z',
                    files: ['src/components/button/Button.vue'],
                    dependencies: ['vue'],
                    registryDependencies: [],
                    examples: [],
                },
            },
        });

        const manifest = await readManifest(tmpDir);
        expect(manifest?.components.button.version).toBe('v0.9.0');
    });
});
