import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import * as configLib from '../src/lib/config.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import * as project from '../src/lib/project.js';
import { diff } from '../src/commands/diff.js';
import { logger } from '../src/lib/logger.js';
import type { BrutalistConfig, DiffResult, RegistryItem } from '../src/lib/types.js';

let mockedReadConfigOptional: ReturnType<typeof vi.spyOn>;
let fetchItemSpy: ReturnType<typeof vi.spyOn>;

function stubRegistryItem(item: RegistryItem, source: string = 'https://example.test/registry'): void {
    fetchItemSpy.mockResolvedValue({ item, source });
}

function createConfig(overrides: Partial<BrutalistConfig> = {}): BrutalistConfig {
    return {
        style: 'brutalism',
        tailwind: { config: 'tailwind.config.js', css: 'src/index.css' },
        aliases: {
            components: '@/components',
            utils: '@/lib/utils',
            composables: '@/composables',
        },
        ...overrides,
    };
}

async function createTmpProject(): Promise<string> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-diff-'));
    await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: { '@/*': ['./src/*'] },
        },
    });
    return tmpDir;
}

async function writeLocalFile(
    tmpDir: string,
    component: string,
    fileName: string,
    content: string,
): Promise<void> {
    const dir = path.join(tmpDir, 'src', 'components', component);
    await fs.mkdirp(dir);
    await fs.writeFile(path.join(dir, fileName), content, 'utf-8');
}

async function runDiffJson(
    tmpDir: string,
    options: Record<string, unknown> = {},
): Promise<DiffResult[]> {
    const output: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
        output.push(args.map(String).join(' '));
    });

    try {
        await diff({
            cwd: tmpDir,
            json: true,
            silent: true,
            ...options,
        } as Parameters<typeof diff>[0]);
    } finally {
        spy.mockRestore();
    }

    return JSON.parse(output.join('')) as DiffResult[];
}

describe('diff command', () => {
    let tmpDir: string;
    let savedEnv: string | undefined;

    beforeEach(async () => {
        mockedReadConfigOptional = vi.spyOn(configLib, 'readConfigOptional');
        fetchItemSpy = vi.spyOn(RegistryClient.prototype, 'fetchItemWithMeta');
        tmpDir = await createTmpProject();
        savedEnv = process.env.BRUTX_NO_CACHE;
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await fs.remove(tmpDir);
        if (savedEnv === undefined) {
            delete process.env.BRUTX_NO_CACHE;
        } else {
            process.env.BRUTX_NO_CACHE = savedEnv;
        }
    });

    describe('file matching with different path formats', () => {
        it('reports mixed component queries when a registry name matches an object property', async () => {
            const installedSource = 'https://installed.example.test/registry';
            const configuredSource = 'https://configured.example.test/registry';
            const integrity = 'sha256-installed';
            mockedReadConfigOptional.mockResolvedValue(createConfig({ registries: [configuredSource] }));
            await fs.outputJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: installedSource,
                        integrity,
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: [],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });
            const constructorSource = `${configuredSource}/v1.2.0`;
            const sources = new Map([
                ['button', installedSource], ['card', configuredSource], ['constructor@1.2.0', constructorSource],
            ]);
            fetchItemSpy.mockImplementation(async (specifier: string) => ({
                item: { name: specifier.split('@')[0], type: 'registry:ui', files: [], integrity },
                source: sources.get(specifier),
            }));

            const results = await runDiffJson(tmpDir, { components: ['button', 'card', 'constructor@1.2.0'] });

            expect(results).toMatchObject([
                { component: 'button', installedIntegrity: integrity, registrySource: installedSource, integrityStatus: 'current' },
                { component: 'card', registrySource: configuredSource, integrityStatus: 'unknown' },
                { component: 'constructor', registrySource: constructorSource, integrityStatus: 'unknown' },
            ]);
            expect(fetchItemSpy.mock.contexts[2]).toMatchObject({ sources: [configuredSource] });
        });

        it.each([
            ['button', undefined, '/installed/v1.2.0', '/installed/v1.2.0', 'current', false],
            ['button@1.2.0', undefined, '/installed', '/installed/v1.2.0', 'current', false],
            ['button@2.0.0', undefined, '/installed', '/installed/v2.0.0', 'outdated', false],
            ['button@latest', undefined, '/installed', '/installed', 'outdated', false],
            ['button@1.2.0', '/configured', '/configured', '/configured/v1.2.0', 'outdated', false],
            ['button@1.2.0', undefined, '/installed', '/installed/v1.2.0', 'outdated', true],
        ])('looks up the installed component for %s with override %s', async (
            specifier, overridePath, sourcePath, hitPath, integrityStatus, partial,
        ) => {
            const origin = 'https://example.test';
            const installedUrl = `${origin}/installed`;
            const installedSource = `${installedUrl}/v1.2.0`;
            const localPath = 'src/composables/useButton.ts';
            const integrity = 'sha256-installed';
            mockedReadConfigOptional.mockResolvedValue(createConfig({ registries: [`${origin}/configured`] }));
            await fs.outputFile(path.join(tmpDir, localPath), 'export const useButton = true');
            await fs.outputJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: installedSource,
                        registryBaseSource: installedUrl,
                        version: '1.2.0',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: [localPath],
                        dependencies: [],
                        registryDependencies: [],
                        examples: [],
                        integrity,
                        ...(partial ? { pendingFiles: ['src/components/ui/button/Button.vue'] } : {}),
                    },
                },
            });
            const registryUrl = `${origin}${sourcePath}`;
            const selectedSource = `${origin}${hitPath}`;
            fetchItemSpy.mockResolvedValue({
                item: {
                    name: 'button',
                    type: 'registry:ui',
                    files: [],
                    integrity: selectedSource === installedSource ? integrity : 'sha256-selected',
                },
                source: selectedSource,
            });

            const [result] = await runDiffJson(tmpDir, {
                components: [specifier],
                ...(overridePath ? { registry: `${origin}${overridePath}` } : {}),
            });

            expect(fetchItemSpy).toHaveBeenCalledWith(specifier, { useCache: true });
            expect(fetchItemSpy.mock.contexts[0]).toMatchObject({ sources: [registryUrl] });
            expect(result).toMatchObject({
                component: 'button',
                files: [{ path: localPath, status: 'removed' }],
                installedIntegrity: integrity,
                integrityStatus,
                registrySource: selectedSource,
            });
        });

        it('discovers installed components from manifest when component directory is missing', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await fs.ensureDir(path.join(tmpDir, '.brutx'));
            await fs.writeJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-button-old',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                        examples: [],
                    },
                },
            });

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>button</template>',
                }],
                integrity: 'sha256-button-new',
            });

            const results = await runDiffJson(tmpDir);

            expect(results).toHaveLength(1);
            expect(results[0]).toMatchObject({
                component: 'button',
                installedIntegrity: 'sha256-button-old',
                latestIntegrity: 'sha256-button-new',
                integrityStatus: 'outdated',
            });
        });

        it('should match registry file with backslash path to local file', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>btn</template>');

            const registryItem: RegistryItem = {
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components\\ui\\button\\Button.vue',
                    content: '<template>old</template>',
                }],
            };
            stubRegistryItem(registryItem);

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results).toHaveLength(1);
            expect(results[0].files).toHaveLength(1);
            expect(results[0].files[0].status).toBe('modified');
        });

        it('should match registry file with forward slash path to local file', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>btn</template>');

            const registryItem: RegistryItem = {
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>old</template>',
                }],
            };
            stubRegistryItem(registryItem);

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results).toHaveLength(1);
            expect(results[0].files).toHaveLength(1);
            expect(results[0].files[0].status).toBe('modified');
        });

        it('should match simple file name without directory prefix', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>btn</template>');

            const registryItem: RegistryItem = {
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'Button.vue',
                    content: '<template>old</template>',
                }],
            };
            stubRegistryItem(registryItem);

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results).toHaveLength(1);
            expect(results[0].files).toHaveLength(1);
            expect(results[0].files[0].status).toBe('modified');
        });
    });

    describe('line ending normalization', () => {
        it('should treat CRLF and LF content as unchanged', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            const lfContent = 'line1\nline2\nline3\n';
            const crlfContent = 'line1\r\nline2\r\nline3\r\n';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', crlfContent);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content: lfContent }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].files[0].status).toBe('unchanged');
        });

        it('should treat CR-only and LF content as unchanged', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            const lfContent = 'line1\nline2\n';
            const crContent = 'line1\rline2\r';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', crContent);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content: lfContent }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].files[0].status).toBe('unchanged');
        });

        it('should treat mixed CRLF and LF as unchanged', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            const lfContent = 'line1\nline2\nline3\n';
            const mixedContent = 'line1\r\nline2\nline3\r\n';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', mixedContent);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content: lfContent }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].files[0].status).toBe('unchanged');
        });

        it('should still detect actual content differences with mixed line endings', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            const registryContent = 'line1\nline2\nline3\n';
            const localContent = 'line1\r\nmodified\r\nline3\r\n';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', localContent);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content: registryContent }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('modified');
            expect(results[0].files[0].status).toBe('modified');
        });
    });

    describe('diff status determination', () => {
        it.each([
            {
                title: 'npm declaration change with identical files',
                installed: { dependencies: ['vue@^3.4'], registryDependencies: [] },
                upstream: { dependencies: ['vue@^3.5'], registryDependencies: [] },
                local: 'upstream content',
                status: 'modified',
                fileStatus: 'unchanged',
                declarationsChanged: true,
                text: '(dependency declarations changed) (update available)',
            },
            {
                title: 'registry declaration removal alongside a local file edit',
                installed: { dependencies: [], registryDependencies: ['primitive'] },
                upstream: { dependencies: [], registryDependencies: [] },
                local: 'local content',
                status: 'modified',
                fileStatus: 'modified',
                declarationsChanged: true,
                text: '(1 file changed, dependency declarations changed) (update available)',
            },
            {
                title: 'declaration order and duplicates',
                installed: { dependencies: ['vue', 'reka-ui'], registryDependencies: ['primitive', 'button'] },
                upstream: { dependencies: ['reka-ui', 'vue', 'vue'], registryDependencies: ['button', 'primitive'] },
                local: 'upstream content',
                status: 'up-to-date',
                fileStatus: 'unchanged',
                declarationsChanged: false,
                text: 'UP-TO-DATE (1)',
            },
            {
                title: 'unregistered local component',
                installed: undefined,
                upstream: { dependencies: ['vue'], registryDependencies: ['primitive'] },
                local: 'upstream content',
                status: 'up-to-date',
                fileStatus: 'unchanged',
                declarationsChanged: undefined,
                text: 'UP-TO-DATE (1)',
            },
        ])('reports $title', async ({ installed, upstream, local, status, fileStatus, declarationsChanged, text }) => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'card', 'Card.vue', local);
            const source = 'https://example.test/registry';
            const integrity = 'sha256-installed';
            if (installed) {
                await fs.outputJson(path.join(tmpDir, '.brutx', 'manifest.json'), {
                    version: 1,
                    components: {
                        card: {
                            name: 'card',
                            registrySource: source,
                            integrity,
                            installedAt: '2026-07-07T00:00:00.000Z',
                            files: ['src/components/card/Card.vue'],
                            registryDependencies: [],
                            baselineProjections: {
                                'src/components/card/Card.vue': { registryPath: 'components/ui/card/Card.vue' },
                            },
                            ...installed,
                        },
                    },
                });
            }
            stubRegistryItem({
                name: 'card',
                type: 'registry:ui',
                title: 'Card',
                description: 'Card',
                files: [{ path: 'components/ui/card/Card.vue', content: 'upstream content' }],
                integrity,
                ...upstream,
            }, source);

            const [result] = await runDiffJson(tmpDir, { components: ['card'] });
            expect(result).toMatchObject({
                status,
                integrityStatus: installed ? 'current' : 'unknown',
                files: [{ status: fileStatus }],
            });
            if (declarationsChanged === undefined) {
                expect(result).not.toHaveProperty('dependencyDeclarationsChanged');
            } else {
                expect(result.dependencyDeclarationsChanged).toBe(declarationsChanged);
            }
            if (fileStatus === 'modified') expect(result.files[0].patch).toContain('+local content');

            const log = vi.spyOn(console, 'log').mockImplementation(() => {});
            try {
                await diff({ cwd: tmpDir, components: ['card'] });
                const output = log.mock.calls.flat().join('\n');
                expect(output).toContain(text);
                if (declarationsChanged) {
                    expect(output).toContain('1 update available');
                } else {
                    expect(output).not.toContain('update available');
                }
            } finally {
                log.mockRestore();
            }
        });

        it('should mark file as modified when content differs', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>local version</template>');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>registry version</template>',
                }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].component).toBe('button');
            expect(results[0].status).toBe('modified');
            expect(results[0].files[0].status).toBe('modified');
            expect(results[0].files[0].patch).toBeDefined();
        });

        it('should compare manifest integrity with latest registry integrity', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'ui/button', 'Button.vue', '<template>button</template>');
            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-installed',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/ui/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>button</template>',
                }],
                integrity: 'sha256-latest',
            } as RegistryItem);

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].installedIntegrity).toBe('sha256-installed');
            expect(results[0].latestIntegrity).toBe('sha256-latest');
            expect(results[0].integrityStatus).toBe('outdated');
            expect(results[0].registrySource).toBe('https://example.test/registry');
            expect(results[0].installedAt).toBe('2026-07-07T00:00:00.000Z');
            expect(fetchItemSpy).toHaveBeenCalledWith('button', { useCache: true });
        });

        it('should let --registry override manifest registry source', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>button</template>');
            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-installed',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>button</template>',
                }],
                integrity: 'sha256-latest',
            } as RegistryItem);

            await runDiffJson(tmpDir, {
                components: ['button'],
                registry: 'https://override.test/registry',
            });

            expect(fetchItemSpy).toHaveBeenCalledWith('button', { useCache: true });
        });

        it('should include unified diff patch for modified files', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>local</template>\n');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>registry</template>\n',
                }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });
            const patch = results[0].files[0].patch;

            expect(patch).toBeDefined();
            expect(patch).toContain('--- registry/');
            expect(patch).toContain('+++ local/');
            expect(patch).toMatch(/^[+-]/m);
        });

        it('should mark file as unchanged when content is identical', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            const content = '<template>exact same content</template>\n';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', content);

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].files[0].status).toBe('unchanged');
            expect(results[0].files[0].patch).toBeUndefined();
        });

        it('should mark file as added when registry has it but local does not', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await fs.mkdirp(path.join(tmpDir, 'src', 'components', 'button'));

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>button</template>',
                }, {
                    path: 'components/ui/button/ButtonGroup.vue',
                    content: '<template>group</template>',
                }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].files).toHaveLength(2);
            expect(results[0].files[0].status).toBe('added');
            expect(results[0].files[1].status).toBe('added');
        });

        it('should mark file as removed when local has it but registry does not', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>button</template>');
            await writeLocalFile(tmpDir, 'button', 'ExtraFile.vue', '<template>extra</template>');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>button</template>',
                }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].files).toHaveLength(2);

            const buttonFile = results[0].files.find(f => f.path.includes('Button.vue'));
            const extraFile = results[0].files.find(f => f.path.includes('ExtraFile.vue'));

            expect(buttonFile?.status).toBe('unchanged');
            expect(extraFile?.status).toBe('removed');
        });

        it('should mark component as modified when it has a mix of file statuses', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>same</template>\n');
            await writeLocalFile(tmpDir, 'button', 'Helper.vue', '<template>local only</template>');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>same</template>\n',
                }, {
                    path: 'components/ui/button/NewFile.vue',
                    content: '<template>new in registry</template>',
                }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('modified');

            const buttonFile = results[0].files.find(f => f.path.includes('Button.vue'));
            const newFile = results[0].files.find(f => f.path.includes('NewFile.vue'));
            const helperFile = results[0].files.find(f => f.path.includes('Helper.vue'));

            expect(buttonFile?.status).toBe('unchanged');
            expect(newFile?.status).toBe('added');
            expect(helperFile?.status).toBe('removed');
        });
    });

    describe('integration', () => {
        it('should handle multiple components in a single diff', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            const buttonContent = '<template>button</template>\n';
            const inputContent = '<template>input</template>\n';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', buttonContent);
            await writeLocalFile(tmpDir, 'input', 'Input.vue', inputContent);

            fetchItemSpy.mockImplementation(async (name: string) => {
                if (name === 'button') {
                    return { source: 'https://example.test/registry', item: {
                        name: 'button',
                        type: 'registry:ui',
                        files: [{
                            path: 'components/ui/button/Button.vue',
                            content: buttonContent,
                        }],
                    } as RegistryItem };
                }
                if (name === 'input') {
                    return { source: 'https://example.test/registry', item: {
                        name: 'input',
                        type: 'registry:ui',
                        files: [{
                            path: 'components/ui/input/Input.vue',
                            content: '<template>different</template>\n',
                        }],
                    } as RegistryItem };
                }
                throw new Error(`Component "${name}" not found`);
            });

            const results = await runDiffJson(tmpDir, {
                components: ['button', 'input'],
            });

            expect(results).toHaveLength(2);

            const buttonResult = results.find(r => r.component === 'button')!;
            expect(buttonResult.status).toBe('up-to-date');

            const inputResult = results.find(r => r.component === 'input')!;
            expect(inputResult.status).toBe('modified');
        });

        it('should auto-discover installed components when none are specified', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', 'btn');
            await writeLocalFile(tmpDir, 'input', 'Input.vue', 'inp');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content: 'btn' }],
            });

            const results = await runDiffJson(tmpDir);

            expect(results.length).toBeGreaterThanOrEqual(2);
            const names = results.map(r => r.component);
            expect(names).toContain('button');
            expect(names).toContain('input');
        });

        it('should handle component with subdirectories', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            await fs.mkdirp(path.join(tmpDir, 'src', 'components', 'data-table'));
            await fs.writeFile(
                path.join(tmpDir, 'src', 'components', 'data-table', 'DataTable.vue'),
                '<template>table</template>\n',
                'utf-8',
            );
            await fs.mkdirp(path.join(tmpDir, 'src', 'components', 'data-table', 'parts'));
            await fs.writeFile(
                path.join(tmpDir, 'src', 'components', 'data-table', 'parts', 'Header.vue'),
                '<template>header</template>\n',
                'utf-8',
            );

            stubRegistryItem({
                name: 'data-table',
                type: 'registry:ui',
                files: [
                    {
                        path: 'components/ui/data-table/DataTable.vue',
                        content: '<template>table</template>\n',
                    },
                    {
                        path: 'components/ui/data-table/parts/Header.vue',
                        content: '<template>header</template>\n',
                    },
                ],
            });

            const results = await runDiffJson(tmpDir, { components: ['data-table'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].files).toHaveLength(2);
            expect(results[0].files.every(f => f.status === 'unchanged')).toBe(true);
        });

        it('should output valid JSON when json option is true', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', 'btn');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{ path: 'components/ui/button/Button.vue', content: 'btn' }],
            });

            const output: string[] = [];
            const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
                output.push(args.map(String).join(' '));
            });

            try {
                await diff({
                    cwd: tmpDir,
                    components: ['button'],
                    json: true,
                    silent: true,
                });
            } finally {
                spy.mockRestore();
            }

            const raw = output.join('');
            expect(() => JSON.parse(raw)).not.toThrow();

            const parsed = JSON.parse(raw) as DiffResult[];
            expect(Array.isArray(parsed)).toBe(true);
            expect(parsed[0]).toHaveProperty('component');
            expect(parsed[0]).toHaveProperty('status');
            expect(parsed[0]).toHaveProperty('files');
        });

        it('should show update availability in non-JSON output when manifest integrity is outdated', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>button</template>');
            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-installed',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: '<template>button</template>',
                }],
                integrity: 'sha256-latest',
            } as RegistryItem);

            logger.setSilent(false);
            const output: string[] = [];
            const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
                output.push(args.map(String).join(' '));
            });

            try {
                await diff({
                    cwd: tmpDir,
                    components: ['button'],
                    silent: false,
                });
            } finally {
                spy.mockRestore();
            }

            expect(output.join('\n')).toContain('update available');
        });

        it('should correctly apply resolveImportAlias to registry content before comparing', async () => {
            const config = createConfig({
                aliases: {
                    components: '~/components',
                    utils: '~/lib/utils',
                    composables: '~/composables',
                },
            });
            mockedReadConfigOptional.mockResolvedValue(config);

            const localContent = '<script>\nimport { cn } from "~/lib/utils";\n</script>\n<template>btn</template>\n';
            await writeLocalFile(tmpDir, 'button', 'Button.vue', localContent);

            const registryContent = '<script>\nimport { cn } from "@/lib/utils";\n</script>\n<template>btn</template>\n';

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [{
                    path: 'components/ui/button/Button.vue',
                    content: registryContent,
                }],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results[0].status).toBe('up-to-date');
            expect(results[0].files[0].status).toBe('unchanged');
        });
    });

    describe('edge cases', () => {
        it('should handle empty component directory', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await fs.mkdirp(path.join(tmpDir, 'src', 'components'));

            const output: string[] = [];
            const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
                output.push(args.map(String).join(' '));
            });

            try {
                await diff({ cwd: tmpDir, json: true, silent: true });
            } finally {
                spy.mockRestore();
            }

            expect(output).toHaveLength(0);
        });

        it('should handle non-existent components directory', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            const aliasSpy = vi.spyOn(project, 'resolveAliasPath')
                .mockResolvedValue(path.join(tmpDir, 'src', 'components'));

            const output: string[] = [];
            const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
                output.push(args.map(String).join(' '));
            });

            try {
                await diff({ cwd: tmpDir, json: true, silent: true });
            } finally {
                spy.mockRestore();
                aliasSpy.mockRestore();
            }

            expect(output).toHaveLength(0);
        });

        it('should return registry-unreachable when registry is unreachable but local files exist', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>btn</template>');

            fetchItemSpy.mockRejectedValue(new Error('Network error: registry unreachable'));

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results).toHaveLength(1);
            expect(results[0].component).toBe('button');
            expect(results[0].status).toBe('registry-unreachable');
            expect(results[0].files).toHaveLength(0);
            expect(results[0].registryError).toBe('Network error: registry unreachable');
        });

        it('should return registry-unreachable when registry is unreachable and no local files exist', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());

            fetchItemSpy.mockRejectedValue(new Error('Network error: registry unreachable'));

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results).toHaveLength(1);
            expect(results[0].component).toBe('button');
            expect(results[0].status).toBe('registry-unreachable');
            expect(results[0].files).toHaveLength(0);
            expect(results[0].registryError).toBe('Network error: registry unreachable');
        });

        it('should handle component with no files in registry', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await writeLocalFile(tmpDir, 'button', 'Button.vue', '<template>btn</template>');

            stubRegistryItem({
                name: 'button',
                type: 'registry:ui',
                files: [],
            });

            const results = await runDiffJson(tmpDir, { components: ['button'] });

            expect(results).toHaveLength(1);
            const removedFiles = results[0].files.filter(f => f.status === 'removed');
            expect(removedFiles.length).toBeGreaterThan(0);
        });

        it('should throw CliError when components.json is missing', async () => {
            mockedReadConfigOptional.mockResolvedValue(null);

            await expect(diff({
                cwd: tmpDir,
                silent: true,
            })).rejects.toThrow('No components.json found');
        });

        it('should handle all files being added (empty local component dir)', async () => {
            mockedReadConfigOptional.mockResolvedValue(createConfig());
            await fs.mkdirp(path.join(tmpDir, 'src', 'components', 'card'));

            stubRegistryItem({
                name: 'card',
                type: 'registry:ui',
                files: [
                    { path: 'components/ui/card/Card.vue', content: '<template>card</template>' },
                    { path: 'components/ui/card/CardHeader.vue', content: '<template>header</template>' },
                ],
            });

            const results = await runDiffJson(tmpDir, { components: ['card'] });

            expect(results[0].status).toBe('modified');
            expect(results[0].files).toHaveLength(2);
            expect(results[0].files.every(f => f.status === 'added')).toBe(true);
        });
    });
});
