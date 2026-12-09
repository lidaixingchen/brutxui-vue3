import { CURRENT_CONFIG_VERSION } from '../src/lib/constants.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';

vi.mock('../src/lib/config.js', async (importOriginal) => {
    const original = await importOriginal<typeof import('../src/lib/config.js')>();
    return {
        ...original,
        readConfigOptional: vi.fn(),
    };
});

import * as configLib from '../src/lib/config.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import { info } from '../src/commands/info.js';
import type { BrutalistConfig, InfoOptions, RegistryItem } from '../src/lib/types.js';
import { DEFAULT_REGISTRY_URL, DEFAULT_REGISTRY_SOURCES } from '../src/lib/constants.js';
import { CliError } from '../src/lib/error.js';
import { isOfflineRequested } from '../src/lib/registry-source.js';

const mockedReadConfigOptional = vi.mocked(configLib.readConfigOptional);
let fetchItemSpy: ReturnType<typeof vi.spyOn>;
function stubRegistryItem(item: RegistryItem, source = DEFAULT_REGISTRY_URL) {
    fetchItemSpy.mockResolvedValue({ item, source });
}

const defaultConfig: BrutalistConfig = {
    $schema: 'https://example.com/schema.json',
    $version: CURRENT_CONFIG_VERSION,
    style: 'brutalism',
    tailwind: { config: 'tailwind.config.js', css: 'src/index.css' },
    aliases: {
        components: '@/components',
        utils: '@/lib/utils',
        composables: '@/composables',
    },
};

async function createTempDir(): Promise<string> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-info-'));
    await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
        compilerOptions: { paths: { '@/*': ['./src/*'] } },
    });
    return tmpDir;
}

async function runInfoJson(
    component: string,
    options: Partial<InfoOptions> & { cwd: string },
): Promise<Record<string, unknown>> {
    const output: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
        output.push(args.map(String).join(' '));
    });

    try {
        await info(component, { json: true, silent: true, ...options });
    } finally {
        spy.mockRestore();
    }

    return JSON.parse(output.join('')) as Record<string, unknown>;
}

describe('info command', () => {
    let tmpDir: string;

    beforeEach(() => {
        fetchItemSpy = vi.spyOn(RegistryClient.prototype, 'fetchItemWithMeta');
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        if (tmpDir) {
            await fs.remove(tmpDir);
        }
    });

    it('keeps simultaneous command offline flags and the caller environment isolated', async () => {
        vi.stubEnv('BRUTX_OFFLINE', '0');
        tmpDir = await createTempDir();
        mockedReadConfigOptional.mockResolvedValue(defaultConfig);
        const bothCommandsFetching = Promise.withResolvers<void>();
        const requests = new Map<string, { offline: boolean; env: string | undefined }>();

        fetchItemSpy.mockImplementation(async (name: string) => {
            requests.set(name, { offline: isOfflineRequested(), env: process.env.BRUTX_OFFLINE });
            if (requests.size === 2) bothCommandsFetching.resolve();
            await bothCommandsFetching.promise;
            return { item: { name, type: 'registry:ui', files: [] }, source: DEFAULT_REGISTRY_URL };
        });

        await Promise.all([
            info('button', { cwd: tmpDir, offline: true, silent: true }),
            info('card', { cwd: tmpDir, offline: false, silent: true }),
        ]);

        expect(requests.get('button')).toEqual({ offline: true, env: '0' });
        expect(requests.get('card')).toEqual({ offline: false, env: '0' });
        expect(process.env.BRUTX_OFFLINE).toBe('0');
    });

    describe('no config', () => {
        it('should throw CliError when readConfigOptional returns null', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(null);

            await expect(
                info('button', { cwd: tmpDir, silent: true }),
            ).rejects.toThrow('No components.json found');
        });

        it('should include "brutx-vue init" hint in the error message', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(null);

            await expect(
                info('button', { cwd: tmpDir, silent: true }),
            ).rejects.toThrow(`Run \`brutx-vue init --cwd "${tmpDir}"\` first.`);
        });
    });

    describe('installed component with registry', () => {
        it.each([false, true])('discovers a direct component without a manifest (ui has files: %s)', async (uiHasFiles) => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            const legacyDir = path.join(tmpDir, 'src', 'components', 'card');
            const uiDir = path.join(tmpDir, 'src', 'components', 'ui', 'card');
            await fs.outputFile(path.join(legacyDir, 'Card.vue'), '<template>card</template>');
            await fs.ensureDir(uiDir);
            if (uiHasFiles) await fs.outputFile(path.join(uiDir, 'Other.vue'), '<template>other</template>');
            stubRegistryItem({ name: 'card', type: 'registry:ui', files: [] });

            const result = await runInfoJson('card', { cwd: tmpDir });

            expect(result).toMatchObject({ status: 'installed', localFiles: ['Card.vue'] });
        });

        it.each(['', 'ui/'])('reports only owned files for a registered %s component', async (layout) => {
            tmpDir = await createTempDir();
            const name = 'button';
            const registrySource = 'https://example.test/installed';
            const componentPath = `src/components/${layout}${name}`;
            const file = `${componentPath}/Button.vue`;
            await fs.outputFile(path.join(tmpDir, file), '<template>button</template>');
            await fs.outputFile(path.join(tmpDir, componentPath, 'Local.vue'), '<template>local</template>');
            await fs.outputFile(path.join(tmpDir, 'src/components/card/Card.vue'), '<template>card</template>');
            await fs.outputJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                version: 1,
                components: {
                    [name]: {
                        name, registrySource, integrity: 'sha256-installed', installedAt: '2026-07-07T00:00:00.000Z',
                        files: [file], dependencies: [], registryDependencies: [],
                    },
                },
            });
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            stubRegistryItem({ name, type: 'registry:ui', files: [] }, registrySource);
            expect(await runInfoJson(name, { cwd: tmpDir })).toMatchObject({
                status: 'installed', localFiles: ['Button.vue'],
            });
            stubRegistryItem({ name: 'card', type: 'registry:ui', files: [] }, registrySource);
            expect(await runInfoJson('card', { cwd: tmpDir })).toMatchObject({
                status: 'installed', localFiles: ['Card.vue'],
            });
        });

        it.each(['directory', 'symlink to directory', 'symlink to file'])(
            'only counts actual files when a recorded shared path is a %s',
            async (kind) => {
                tmpDir = await createTempDir();
                const name = 'button';
                const source = 'https://example.test/installed';
                const sharedFile = 'src/composables/useButton.ts';
                const sharedPath = path.join(tmpDir, sharedFile);
                if (kind === 'directory') {
                    await fs.ensureDir(sharedPath);
                } else {
                    const target = path.join(tmpDir, 'src', 'shared-target');
                    if (kind === 'symlink to directory') await fs.ensureDir(target);
                    else await fs.outputFile(target, 'export const useButton = true');
                    await fs.ensureSymlink(target, sharedPath);
                }
                await fs.outputJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                    version: 1,
                    components: {
                        [name]: {
                            name,
                            registrySource: source,
                            integrity: 'sha256-installed',
                            installedAt: '2026-07-07T00:00:00.000Z',
                            files: [sharedFile],
                            dependencies: [],
                            registryDependencies: [],
                        },
                    },
                });
                mockedReadConfigOptional.mockResolvedValue(defaultConfig);
                stubRegistryItem({ name, type: 'registry:ui', files: [] }, source);

                const result = await runInfoJson(name, { cwd: tmpDir });

                const isFile = kind === 'symlink to file';
                expect(result).toMatchObject({
                    status: isFile ? 'installed' : 'not-installed',
                    localFiles: isFile ? [sharedFile] : [],
                });
            },
        );

        it.each([
            ['@scope/button', undefined, '/installed/v1.2.0', '/installed/v1.2.0'],
            ['@scope/button@v1.2.0', undefined, '/installed', '/installed/v1.2.0'],
            ['@scope/button@1.2.0', '/configured', '/configured', '/configured/v1.2.0'],
            ['@scope/button@2.0.0', undefined, '/installed', '/installed/v2.0.0'],
            ['@scope/button@latest', undefined, '/installed', '/installed'],
        ])('reads the local installation for %s with override %s', async (specifier, override, base, hit) => {
            tmpDir = await createTempDir();
            const origin = 'https://example.test';
            const name = '@scope/button';
            const componentFile = `src/components/ui/${name}/Button.vue`;
            const sharedFile = 'src/composables/useButton.ts';
            const files = [componentFile, sharedFile, 'src/types/missing.ts'];
            await fs.outputFile(path.join(tmpDir, componentFile), '<template>button</template>');
            await fs.outputFile(path.join(tmpDir, sharedFile), 'export const useButton = true');
            await fs.outputJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                version: 1,
                components: {
                    [name]: {
                        name,
                        registrySource: `${origin}/installed/v1.2.0`,
                        registryBaseSource: `${origin}/installed`,
                        version: '1.2.0',
                        integrity: 'sha256-installed',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files,
                        dependencies: [],
                        registryDependencies: [],
                        examples: [],
                    },
                },
            });
            mockedReadConfigOptional.mockResolvedValue({ ...defaultConfig, registries: [`${origin}/configured`] });
            fetchItemSpy.mockResolvedValue({ item: { name, files: [] }, source: `${origin}${hit}` });

            const result = await runInfoJson(specifier, {
                cwd: tmpDir,
                ...(override ? { registry: `${origin}${override}` } : {}),
            });

            expect(fetchItemSpy).toHaveBeenCalledWith(specifier);
            expect(fetchItemSpy.mock.contexts[0]).toMatchObject({ sources: [`${origin}${base}`] });
            expect(result).toMatchObject({ name, localFiles: ['Button.vue', sharedFile], source: `${origin}${hit}`, status: 'installed' });
        });

        it('should report status as installed with registry item and local files', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const registryItem: RegistryItem = {
                name: 'button',
                type: 'registry:ui',
                files: [
                    { path: 'components/ui/button/Button.vue', content: '<template>btn</template>' },
                    { path: 'components/ui/button/button-variants.ts', content: 'export const variants = {}' },
                ],
                dependencies: ['reka-ui'],
            };
            stubRegistryItem(registryItem);

            const componentDir = path.join(tmpDir, 'src', 'components', 'button');
            await fs.mkdirp(componentDir);
            await fs.writeFile(path.join(componentDir, 'Button.vue'), '<template>btn</template>');
            await fs.writeFile(path.join(componentDir, 'button-variants.ts'), 'export const variants = {}');

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.name).toBe('button');
            expect(result.status).toBe('installed');
            expect(result.registryItem).not.toBeNull();
            expect((result.registryItem as Record<string, unknown>).name).toBe('button');
            expect(result.localFiles).toHaveLength(2);
            expect(result.localFiles).toContain('Button.vue');
            expect(result.localFiles).toContain('button-variants.ts');
        });

        it('should call getItem with the component name and default registry URL', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            const componentDir = path.join(tmpDir, 'src', 'components', 'button');
            await fs.mkdirp(componentDir);
            await fs.writeFile(path.join(componentDir, 'Button.vue'), '<template>btn</template>');

            await runInfoJson('button', { cwd: tmpDir });

            expect(fetchItemSpy).toHaveBeenCalledWith('button');
        });
    });

    describe('not-installed component', () => {
        it('should report status as not-installed when registry item exists but no local files', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const registryItem: RegistryItem = {
                name: 'button',
                type: 'registry:ui',
                files: [
                    { path: 'components/ui/button/Button.vue', content: '<template>btn</template>' },
                ],
            };
            stubRegistryItem(registryItem);

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.name).toBe('button');
            expect(result.status).toBe('not-installed');
            expect(result.registryItem).not.toBeNull();
            expect(result.localFiles).toEqual([]);
        });

        it('should report not-installed when component directory does not exist', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'card',
                type: 'registry:ui',
                files: [{ path: 'Card.vue', content: '<template>card</template>' }],
            });

            await fs.ensureDir(path.join(tmpDir, 'src', 'components'));

            const result = await runInfoJson('card', { cwd: tmpDir });

            expect(result.status).toBe('not-installed');
            expect(result.localFiles).toEqual([]);
        });
    });

    describe('registry unreachable', () => {
        it('should report status as registry-unreachable when registry throws but local files exist', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(new Error('Network error'));

            const componentDir = path.join(tmpDir, 'src', 'components', 'button');
            await fs.mkdirp(componentDir);
            await fs.writeFile(path.join(componentDir, 'Button.vue'), '<template>btn</template>');

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.name).toBe('button');
            expect(result.status).toBe('registry-unreachable');
            expect(result.registryItem).toBeNull();
            expect(result.localFiles).toHaveLength(1);
            expect(result.localFiles).toContain('Button.vue');
        });

        it('should gracefully handle various registry error types', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(new Error('ETIMEDOUT'));

            const componentDir = path.join(tmpDir, 'src', 'components', 'button');
            await fs.mkdirp(componentDir);
            await fs.writeFile(path.join(componentDir, 'Button.vue'), '<template>btn</template>');

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.status).toBe('registry-unreachable');
            expect(result.registryItem).toBeNull();
        });
    });

    describe('registry unreachable and no local files', () => {
        it('should report status as registry-unreachable when both registry and local files are unavailable', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(new Error('Network error'));

            const result = await runInfoJson('nonexistent', { cwd: tmpDir });

            expect(result.name).toBe('nonexistent');
            expect(result.status).toBe('registry-unreachable');
            expect(result.registryItem).toBeNull();
            expect(result.localFiles).toEqual([]);
        });

        it('should report registry-unreachable when component directory is empty and registry fails', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(new Error('Network error'));

            await fs.mkdirp(path.join(tmpDir, 'src', 'components', 'ghost'));

            const result = await runInfoJson('ghost', { cwd: tmpDir });

            expect(result.status).toBe('registry-unreachable');
            expect(result.localFiles).toEqual([]);
        });
    });

    describe('JSON output format', () => {
        it('should output valid JSON when json option is true', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            const componentDir = path.join(tmpDir, 'src', 'components', 'button');
            await fs.mkdirp(componentDir);
            await fs.writeFile(path.join(componentDir, 'Button.vue'), '<template>btn</template>');

            const output: string[] = [];
            const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
                output.push(args.map(String).join(' '));
            });

            try {
                await info('button', { cwd: tmpDir, json: true, silent: true });
            } finally {
                spy.mockRestore();
            }

            const raw = output.join('');
            expect(() => JSON.parse(raw)).not.toThrow();
        });

        it('should contain all expected keys in JSON output', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result).toHaveProperty('name');
            expect(result).toHaveProperty('registryItem');
            expect(result).toHaveProperty('localFiles');
            expect(result).toHaveProperty('source');
            expect(result).toHaveProperty('status');
        });

        it('should include the registry source URL in JSON output', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.source).toBe(DEFAULT_REGISTRY_URL);
        });
    });

    describe('custom registry source', () => {
        it('should pass custom registry URL to getItem', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const customRegistry = 'https://custom-registry.example.com/registry';
            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            await runInfoJson('button', { cwd: tmpDir, registry: customRegistry });

            expect(fetchItemSpy).toHaveBeenCalledWith('button');
        });

        it('should reflect custom registry source in JSON output', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const customRegistry = 'https://custom-registry.example.com/registry';
            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            }, customRegistry);

            const result = await runInfoJson('button', { cwd: tmpDir, registry: customRegistry });

            expect(result.source).toBe(customRegistry);
        });

        it('should use default registry URL when no registry option is provided', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(fetchItemSpy).toHaveBeenCalledWith('button');
            expect(result.source).toBe(DEFAULT_REGISTRY_URL);
        });
    });

    describe('component with dependencies', () => {
        it('should include dependencies in registry item', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const registryItem: RegistryItem = {
                name: 'data-table',
                type: 'registry:ui',
                files: [
                    { path: 'components/ui/data-table/DataTable.vue', content: '<template>table</template>' },
                ],
                dependencies: ['reka-ui', '@lucide/vue'],
                registryDependencies: ['button', 'input'],
            };
            stubRegistryItem(registryItem);

            const result = await runInfoJson('data-table', { cwd: tmpDir });

            const regItem = result.registryItem as Record<string, unknown>;
            expect(regItem).not.toBeNull();
            expect(regItem.dependencies).toEqual(['reka-ui', '@lucide/vue']);
            expect(regItem.registryDependencies).toEqual(['button', 'input']);
        });

        it('should handle component with no dependencies', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const registryItem: RegistryItem = {
                name: 'badge',
                type: 'registry:ui',
                files: [
                    { path: 'Badge.vue', content: '<template>badge</template>' },
                ],
            };
            stubRegistryItem(registryItem);

            const result = await runInfoJson('badge', { cwd: tmpDir });

            const regItem = result.registryItem as Record<string, unknown>;
            expect(regItem.dependencies).toBeUndefined();
            expect(regItem.registryDependencies).toBeUndefined();
        });

        it('should handle component with empty dependency arrays', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            const registryItem: RegistryItem = {
                name: 'badge',
                type: 'registry:ui',
                files: [
                    { path: 'Badge.vue', content: '<template>badge</template>' },
                ],
                dependencies: [],
                registryDependencies: [],
            };
            stubRegistryItem(registryItem);

            const result = await runInfoJson('badge', { cwd: tmpDir });

            const regItem = result.registryItem as Record<string, unknown>;
            expect(regItem.dependencies).toEqual([]);
            expect(regItem.registryDependencies).toEqual([]);
        });
    });

    describe('local files with subdirectories', () => {
        it('should include nested file paths in localFiles', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'data-table',
                type: 'registry:ui',
                files: [
                    { path: 'components/ui/data-table/DataTable.vue', content: '<template>table</template>' },
                    { path: 'components/ui/data-table/parts/Header.vue', content: '<template>header</template>' },
                ],
            });

            const baseDir = path.join(tmpDir, 'src', 'components', 'data-table');
            await fs.mkdirp(baseDir);
            await fs.writeFile(path.join(baseDir, 'DataTable.vue'), '<template>table</template>');
            await fs.mkdirp(path.join(baseDir, 'parts'));
            await fs.writeFile(path.join(baseDir, 'parts', 'Header.vue'), '<template>header</template>');

            const result = await runInfoJson('data-table', { cwd: tmpDir });

            expect(result.status).toBe('installed');
            expect(result.localFiles).toHaveLength(2);
            expect(result.localFiles).toContain('DataTable.vue');
            expect(result.localFiles).toContain('parts/Header.vue');
        });

        it('should handle deeply nested subdirectories', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'complex',
                type: 'registry:ui',
                files: [
                    { path: 'Complex.vue', content: '<template>complex</template>' },
                ],
            });

            const baseDir = path.join(tmpDir, 'src', 'components', 'complex');
            await fs.mkdirp(baseDir);
            await fs.writeFile(path.join(baseDir, 'Complex.vue'), '<template>complex</template>');
            await fs.mkdirp(path.join(baseDir, 'parts', 'inner'));
            await fs.writeFile(path.join(baseDir, 'parts', 'inner', 'Deep.vue'), '<template>deep</template>');
            await fs.mkdirp(path.join(baseDir, 'utils'));
            await fs.writeFile(path.join(baseDir, 'utils', 'helpers.ts'), 'export const helper = () => {}');

            const result = await runInfoJson('complex', { cwd: tmpDir });

            expect(result.localFiles).toHaveLength(3);
            expect(result.localFiles).toContain('Complex.vue');
            expect(result.localFiles).toContain('parts/inner/Deep.vue');
            expect(result.localFiles).toContain('utils/helpers.ts');
        });

        it('should report registry-unreachable with subdirectory files even when registry is unreachable', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(new Error('Network error'));

            const baseDir = path.join(tmpDir, 'src', 'components', 'data-table');
            await fs.mkdirp(baseDir);
            await fs.writeFile(path.join(baseDir, 'DataTable.vue'), '<template>table</template>');
            await fs.mkdirp(path.join(baseDir, 'parts'));
            await fs.writeFile(path.join(baseDir, 'parts', 'Header.vue'), '<template>header</template>');

            const result = await runInfoJson('data-table', { cwd: tmpDir });

            expect(result.status).toBe('registry-unreachable');
            expect(result.registryItem).toBeNull();
            expect(result.localFiles).toHaveLength(2);
            expect(result.localFiles).toContain('DataTable.vue');
            expect(result.localFiles).toContain('parts/Header.vue');
        });
    });

    describe('edge cases', () => {
        it('should use cwd from options instead of process.cwd()', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(new Error('Network error'));

            await runInfoJson('button', { cwd: tmpDir });

            expect(mockedReadConfigOptional).toHaveBeenCalledWith(tmpDir, expect.anything());
        });

        it('should handle component with single file', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'badge',
                type: 'registry:ui',
                files: [{ path: 'Badge.vue', content: '<template>badge</template>' }],
            });

            const componentDir = path.join(tmpDir, 'src', 'components', 'badge');
            await fs.mkdirp(componentDir);
            await fs.writeFile(path.join(componentDir, 'Badge.vue'), '<template>badge</template>');

            const result = await runInfoJson('badge', { cwd: tmpDir });

            expect(result.status).toBe('installed');
            expect(result.localFiles).toHaveLength(1);
            expect(result.localFiles).toContain('Badge.vue');
        });

        it('should not produce JSON output when json option is false', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'Button.vue', content: '<template>btn</template>' }],
            });

            const output: string[] = [];
            const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
                output.push(args.map(String).join(' '));
            });

            try {
                await info('button', { cwd: tmpDir, json: false, silent: true });
            } finally {
                spy.mockRestore();
            }

            // With silent: true and json: false, the logger suppresses all output
            // and console.log (used only for JSON) is not called
            const raw = output.join('');
            expect(() => JSON.parse(raw)).toThrow();
        });

        it('should correctly resolve alias path using config aliases', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue({
                ...defaultConfig,
                aliases: { ...defaultConfig.aliases, components: '@/custom' },
            });
            await fs.outputFile(path.join(tmpDir, 'src', 'custom', 'button', 'Button.vue'), '<template>button</template>');
            fetchItemSpy.mockRejectedValue(new Error('Network error'));

            expect(await runInfoJson('button', { cwd: tmpDir })).toMatchObject({ localFiles: ['Button.vue'] });
        });
    });

    describe('not-found component', () => {
        it('should report not-found when registry returns 404 for the component', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(
                new CliError('Component "button" not found in registry: Not Found', {
                    code: 'COMPONENT_NOT_FOUND',
                })
            );

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.status).toBe('not-found');
            expect(result.registryItem).toBeNull();
        });

        it('should report not-found when local registry file is missing', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(
                new CliError('Component "button" not found in local registry: /tmp/registry', {
                    code: 'COMPONENT_NOT_FOUND',
                })
            );

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.status).toBe('not-found');
        });

        it('should keep registry-unreachable for network errors', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(
                new CliError('All 1 registry source(s) failed. Last error: ETIMEDOUT', {
                    code: 'REGISTRY_FETCH_FAILED',
                })
            );

            const result = await runInfoJson('button', { cwd: tmpDir });

            expect(result.status).toBe('registry-unreachable');
        });
    });

    describe('component name path safety', () => {
        it('should throw PATH_UNSAFE for component name containing ".."', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            await expect(info('../secret', { cwd: tmpDir, silent: true }))
                .rejects.toMatchObject({ code: 'PATH_UNSAFE', exitCode: 2 });
        });

        it('should throw PATH_UNSAFE for component name containing backslash', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            await expect(info('a\\b', { cwd: tmpDir, silent: true }))
                .rejects.toMatchObject({ code: 'PATH_UNSAFE' });
        });

        it('should throw PATH_UNSAFE for names escaping the components dir after normalization', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);

            // 'a/../../secret' 归一化后位于 components 目录之外，由解析后越界检查兜底拒绝
            await expect(info('a/../../secret', { cwd: tmpDir, silent: true }))
                .rejects.toMatchObject({ code: 'PATH_UNSAFE' });
        });

        it('should allow scoped component names (containing "/") inside the components dir', async () => {
            tmpDir = await createTempDir();
            mockedReadConfigOptional.mockResolvedValue(defaultConfig);
            fetchItemSpy.mockRejectedValue(
                new CliError('All 1 registry source(s) failed. Last error: ETIMEDOUT', {
                    code: 'REGISTRY_FETCH_FAILED',
                })
            );

            const result = await runInfoJson('scope/button', { cwd: tmpDir });

            expect(result.name).toBe('scope/button');
            expect(result.status).toBe('registry-unreachable');
        });
    });
});
