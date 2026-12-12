import { CURRENT_CONFIG_VERSION } from '../src/lib/constants.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import * as project from '../src/lib/project.js';
import * as prompts from '@inquirer/prompts';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { add } from '../src/commands/add.js';
import { remove } from '../src/commands/remove.js';
import { update } from '../src/commands/update.js';
import { CliError } from '../src/lib/error.js';
import { logger } from '../src/lib/logger.js';
import type { BrutalistConfig, RegistryItem } from '../src/lib/types.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import { readManifest, updateInstalledComponents } from '../src/lib/manifest.js';
import { ProjectContext } from '../src/lib/project-context.js';
import { DiskFileSystemAdapter } from '../src/lib/fs/disk-fs.js';
import type { FileTransaction } from '../src/lib/file-transaction.js';

vi.mock('../src/lib/project.js', async (importOriginal) => {
    const original = await importOriginal<typeof project>();
    return {
        ...original,
        resolveAliasPath: vi.fn(),
    };
});

vi.mock('@inquirer/prompts', () => ({
    confirm: vi.fn().mockResolvedValue(true),
}));

const mockedReadConfigSafe = { mockResolvedValue: vi.fn() };
const mockedResolveAliasPath = vi.mocked(project.resolveAliasPath);
const mockedConfirm = vi.mocked(prompts.confirm);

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

describe('remove command', () => {
    let tmpDir: string;
    let savedEnv: string | undefined;
    let logSpy: ReturnType<typeof vi.spyOn>;
    let warnSpy: ReturnType<typeof vi.spyOn>;
    let infoSpy: ReturnType<typeof vi.spyOn>;
    let successSpy: ReturnType<typeof vi.spyOn>;
    let boldSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(async () => {
        vi.clearAllMocks();
        mockedConfirm.mockReset().mockResolvedValue(true);
        tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-remove-'));
        await fs.writeJson(path.join(tmpDir, 'components.json'), defaultConfig);
        savedEnv = process.env.BRUTX_NO_CACHE;
        process.env.BRUTX_NO_CACHE = '1';

        logSpy = vi.spyOn(logger, 'log');
        warnSpy = vi.spyOn(logger, 'warn');
        infoSpy = vi.spyOn(logger, 'info');
        successSpy = vi.spyOn(logger, 'success');
        boldSpy = vi.spyOn(logger, 'bold');

        mockedResolveAliasPath.mockImplementation(async (alias: string) => {
            const cleaned = alias.replace(/^@/, '').replace(/^[\\/]/, '');
            return path.join(tmpDir, 'src', cleaned);
        });

        vi.spyOn(RegistryClient.prototype, 'fetchItem').mockImplementation(async (name: string) => {
            if (name === 'button') {
                return {
                    name: 'button',
                    type: 'registry:ui',
                    files: [],
                    dependencies: [],
                    registryDependencies: [],
                    tailwind: {},
                    cssVars: {},
                } satisfies RegistryItem;
            }
            if (name === 'card') {
                return {
                    name: 'card',
                    type: 'registry:ui',
                    files: [],
                    dependencies: [],
                    registryDependencies: ['button'],
                    tailwind: {},
                    cssVars: {},
                } satisfies RegistryItem;
            }
            throw new Error(`Unknown component: ${name}`);
        });
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        await fs.remove(tmpDir);
        if (savedEnv === undefined) {
            delete process.env.BRUTX_NO_CACHE;
        } else {
            process.env.BRUTX_NO_CACHE = savedEnv;
        }
    });

    async function createComponent(componentName: string, files: Record<string, string>): Promise<string> {
        const dir = path.join(tmpDir, 'src', 'components', componentName);
        await fs.mkdirp(dir);
        for (const [fileName, content] of Object.entries(files)) {
            await fs.writeFile(path.join(dir, fileName), content, 'utf-8');
        }
        return dir;
    }

    async function registerComponent(name: string, directory: string, extraFiles: string[] = []): Promise<void> {
        const item = await new RegistryClient().fetchItem(name);
        const files = (await fs.readdir(directory)).map(file => path.join(directory, file));
        await updateInstalledComponents(tmpDir, [{
            item: { ...item, integrity: `sha256-${name}` },
            registrySource: 'https://example.test/registry',
            files: [...files, ...extraFiles],
        }]);
    }

    function getLoggedMessages(spy: ReturnType<typeof vi.spyOn>): string[] {
        return spy.mock.calls.map(call => String(call[0]));
    }

    it('reports committed removals when backup cleanup fails', async () => {
        const componentDir = await createComponent('button', { 'Button.vue': '<template><button /></template>' });
        await registerComponent('button', componentDir);
        const originalRemove = DiskFileSystemAdapter.prototype.remove;
        const cleanupError = new Error('temporary cleanup failure');
        let injected = false;
        vi.spyOn(DiskFileSystemAdapter.prototype, 'remove').mockImplementation(async function (this: DiskFileSystemAdapter, file, options) {
            if (!injected && path.basename(file).startsWith('brutx-tx-')) {
                injected = true;
                throw cleanupError;
            }
            await originalRemove.call(this, file, options);
        });

        const removal = remove(['button'], { cwd: tmpDir, silent: true, yes: true });
        await expect(removal).rejects.toThrow(/components were removed.*cleanup failed/i);
        await expect(removal).rejects.toMatchObject({ cause: { committed: true, cause: cleanupError } });
        const failure: unknown = await removal.catch((error: unknown) => error);
        const { cause } = failure as { cause: { transaction: FileTransaction } };
        expect(await fs.pathExists(componentDir)).toBe(false);
        expect((await readManifest(tmpDir))?.components.button).toBeUndefined();
        await cause.transaction.commit();
        expect(await cause.transaction.hasProjectWriteLock()).toBe(false);
    });

    describe('validation', () => {
        it('should throw CliError when components array is empty', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            await expect(
                remove([], { cwd: tmpDir, silent: true, yes: true }),
            ).rejects.toThrow(CliError);

            await expect(
                remove([], { cwd: tmpDir, silent: true, yes: true }),
            ).rejects.toThrow('Please specify at least one component to remove.');
        });

        it('should throw CliError when no components.json found', async () => {
            mockedReadConfigSafe.mockResolvedValue(null);
            await fs.remove(path.join(tmpDir, 'components.json'));

            await expect(
                remove(['button'], { cwd: tmpDir, silent: true, yes: true })
            ).rejects.toThrow(CliError);

            await expect(
                remove(['button'], { cwd: tmpDir, silent: true, yes: true }),
            ).rejects.toThrow('No components.json found');
        });
    });

    describe('component not installed', () => {
        it('should log warning and return when specified component does not exist', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            await fs.mkdirp(path.join(tmpDir, 'src', 'components'));

            await remove(['nonexistent'], { cwd: tmpDir, silent: true, yes: true });

            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('not installed'))).toBe(true);
            expect(warnMessages.some(m => m.includes('nonexistent'))).toBe(true);

            const infoMessages = getLoggedMessages(infoSpy);
            expect(infoMessages.some(m => m.includes('No components to remove'))).toBe(true);
        });
    });

    describe('dry-run', () => {
        it('should show what would be removed without actually removing', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const buttonDir = await createComponent('button', {
                'Button.vue': '<template><button>Click</button></template>',
            });

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true, dryRun: true, yes: true });

            expect(await fs.pathExists(buttonDir)).toBe(true);

            const boldMessages = getLoggedMessages(boldSpy);
            expect(boldMessages.some(m => m.includes('Dry Run'))).toBe(true);
            expect(boldMessages.some(m => m.includes('Would remove'))).toBe(true);
        });

        it('should display file count for each component in dry-run output', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
                'button-variants.ts': 'export const variants = {};',
            });

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true, dryRun: true, yes: true });

            const logMessages = getLoggedMessages(logSpy);
            const buttonLine = logMessages.find(m => m.includes('button'));
            expect(buttonLine).toBeDefined();
            expect(buttonLine).toMatch(/2 file/);
        });

        it.each(['button', 'ui/button'])('previews the same removal count as execution for a shared file under %s', async (directory) => {
            const buttonDir = await createComponent(directory, {
                'Button.vue': '<template>btn</template>',
                'button-variants.ts': 'export const variants = {};',
                'shared.ts': 'export const shared = true;',
            });
            const cardDir = await createComponent('card', { 'Card.vue': '<template>card</template>' });
            await createComponent('manual', { 'Manual.vue': '<template>manual</template>' });
            const shared = path.join(buttonDir, 'shared.ts');
            const registrySource = 'https://example.test/registry';
            const client = new RegistryClient();
            await updateInstalledComponents(tmpDir, [
                {
                    item: { ...await client.fetchItem('button'), integrity: 'sha256-button' },
                    registrySource,
                    files: [path.join(buttonDir, 'Button.vue'), path.join(buttonDir, 'button-variants.ts'), shared],
                },
                {
                    item: { ...await client.fetchItem('card'), integrity: 'sha256-card' },
                    registrySource,
                    files: [path.join(cardDir, 'Card.vue'), shared],
                },
            ]);

            await remove(['button'], { cwd: tmpDir, silent: true, dryRun: true, yes: true });
            expect(getLoggedMessages(logSpy)).toContainEqual(expect.stringMatching(/button \(2 files\)/));
            expect(getLoggedMessages(logSpy)).not.toContainEqual(expect.stringContaining('Orphaned files:'));
            expect(await fs.pathExists(path.join(buttonDir, 'Button.vue'))).toBe(true);

            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });
            expect(getLoggedMessages(successSpy)).toContainEqual(expect.stringContaining('Removed 2 file(s)'));
            expect(await fs.readdir(buttonDir)).toEqual(['shared.ts']);
            const context = await ProjectContext.load(tmpDir);
            expect(await context.getInstalledComponentNames()).toEqual(['card', 'manual']);
        });

        it('should list orphaned files in dry-run output', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const buttonDir = await createComponent('button', {
                'Button.vue': `<script setup>import { useButton } from '@/composables/useButton.ts';</script>\n<template>btn</template>`,
            });
            const composablesDir = path.join(tmpDir, 'src', 'composables');
            await fs.mkdirp(composablesDir);
            await fs.writeFile(
                path.join(composablesDir, 'useButton.ts'),
                'export function useButton() {}',
                'utf-8',
            );

            await registerComponent('button', buttonDir, [path.join(composablesDir, 'useButton.ts')]);
            await remove(['button'], { cwd: tmpDir, silent: true, dryRun: true, yes: true });

            const logMessages = getLoggedMessages(logSpy);
            expect(logMessages.some(m => m.includes('Orphaned'))).toBe(true);
        });
    });

    describe('successful removal with --yes', () => {
        it('keeps project files after an update drops a skipped registry file', async () => {
            vi.mocked(RegistryClient.prototype.fetchItem).mockRestore();
            const registry = 'https://raw.githubusercontent.com/org/repo/main/registry';
            const sourceFor = (version: string) => registry.replace('/main/', `/v${version}/`);
            const componentPath = 'components/ui/button';
            const custom = { path: `${componentPath}/custom.ts`, content: 'export const custom = false;\n', type: 'registry:ui' as const };
            const helper = {
                path: `${componentPath}/helper.ts`,
                content: "import { projectHelper } from '@/composables/project-helper';\nexport const helper = projectHelper;\n",
                type: 'registry:ui' as const,
            };
            const itemFor = (files: RegistryItem['files']): RegistryItem => ({
                name: 'button', type: 'registry:ui', title: 'Button', description: 'Button component',
                files, dependencies: [], registryDependencies: [], examples: [],
                tailwind: {}, cssVars: {}, integrity: computeRegistryIntegrity(files),
            });
            const items = new Map([
                [`${sourceFor('2.0.0')}/button.json`, itemFor([custom, helper])],
                [`${sourceFor('3.0.0')}/button.json`, itemFor([helper])],
            ]);
            vi.stubGlobal('fetch', vi.fn(async (url: string) => {
                const item = items.get(url);
                return item ? Response.json(item) : new Response(null, { status: 404 });
            }));
            const localContent = 'export const custom = true;\n';
            const customPath = `src/${custom.path}`;
            const helperPath = `src/${helper.path}`;
            const unusedPath = path.join(tmpDir, 'src', componentPath, 'unused.ts');
            const projectHelper = path.join(tmpDir, 'src/composables/project-helper.ts');
            await fs.outputFile(path.join(tmpDir, customPath), localContent);
            await fs.outputFile(unusedPath, 'export const unused = true;\n');
            await fs.outputFile(path.join(tmpDir, 'src/App.vue'), '<script setup>import "./components/ui/button/custom";</script>');
            await fs.outputFile(projectHelper, 'export const projectHelper = true;\n');
            await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
            const options = { cwd: tmpDir, yes: true, silent: true, cache: false };

            await add(['button@2.0.0'], { ...options, registry });
            expect((await readManifest(tmpDir))?.components.button).toMatchObject({ files: [helperPath], pendingFiles: [customPath] });

            await update(['button@3.0.0'], { ...options, acrossVersions: true });
            const updated = (await readManifest(tmpDir))?.components.button;
            expect(updated).toMatchObject({ version: '3.0.0', files: [helperPath] });
            expect(updated?.pendingFiles).toBeUndefined();

            await remove(['button'], { ...options, dryRun: true });
            expect(getLoggedMessages(logSpy)).toContainEqual(expect.stringMatching(/button \(1 file\)/));
            expect(getLoggedMessages(logSpy)).not.toContainEqual(expect.stringContaining('Orphaned files:'));

            await remove(['button'], options);
            expect(getLoggedMessages(successSpy)).toContainEqual(expect.stringContaining('Removed 1 file(s) and 0 orphaned file(s).'));
            expect(await fs.pathExists(path.join(tmpDir, helperPath))).toBe(false);
            expect(await fs.readFile(path.join(tmpDir, customPath), 'utf-8')).toBe(localContent);
            expect(await fs.pathExists(projectHelper)).toBe(true);
            expect((await readManifest(tmpDir))?.components.button).toBeUndefined();

            await remove(['button'], { ...options, dryRun: true });
            await remove(['button'], options);
            expect(await fs.readFile(path.join(tmpDir, customPath), 'utf-8')).toBe(localContent);
            expect(await fs.pathExists(unusedPath)).toBe(true);
        });

        it('should remove component directory and show success message', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const buttonDir = await createComponent('button', {
                'Button.vue': '<template><button>Click</button></template>',
                'button-variants.ts': 'export const variants = {};',
            });

            expect(await fs.pathExists(buttonDir)).toBe(true);

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            expect(await fs.pathExists(buttonDir)).toBe(false);

            const successMessages = getLoggedMessages(successSpy);
            expect(successMessages.some(m => m.includes('Removed'))).toBe(true);
            expect(successMessages.some(m => m.includes('2 file(s)'))).toBe(true);
        });

        it('should not prompt for confirmation when --yes is set', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            expect(mockedConfirm).not.toHaveBeenCalled();
        });

        it('should remove deleted components from the install manifest', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            await createComponent('card', {
                'Card.vue': '<template>card</template>',
            });
            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-button',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                    card: {
                        name: 'card',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-card',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/card/Card.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });

            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            const manifest = await fs.readJson(manifestPath);
            expect(manifest.components.button).toBeUndefined();
            expect(manifest.components.card).toBeDefined();
        });

        it('should remove manifest-only components when local directory is missing', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-button',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });

            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            const manifest = await fs.readJson(manifestPath);
            expect(manifest.components.button).toBeUndefined();
            const successMessages = getLoggedMessages(successSpy);
            expect(successMessages.some(m => m.includes('0 file(s)'))).toBe(true);
        });

        it('should remove manifest-known files that are no longer referenced', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            const composablePath = path.join(tmpDir, 'src', 'composables', 'useButton.ts');
            await fs.ensureDir(path.dirname(composablePath));
            await fs.writeFile(composablePath, 'export function useButton() {}', 'utf-8');
            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://example.test/registry',
                        integrity: 'sha256-button',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: [
                            'src/components/button/Button.vue',
                            'src/composables/useButton.ts',
                        ],
                        dependencies: [],
                        registryDependencies: [],
                    },
                },
            });

            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            expect(await fs.pathExists(composablePath)).toBe(false);
        });
    });

    describe('removal cancelled by user', () => {
        it('should keep component directory when user declines confirmation', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            mockedConfirm.mockResolvedValueOnce(false);

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template><button>Click</button></template>',
            });

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true });

            expect(await fs.pathExists(buttonDir)).toBe(true);

            const infoMessages = getLoggedMessages(infoSpy);
            expect(infoMessages.some(m => m.includes('Removal cancelled'))).toBe(true);
        });

        it('asks the user to rerun removal after a component is reinstalled while confirmation is pending', async () => {
            const buttonDir = await createComponent('button', { 'Button.vue': '<template>original</template>' });
            const file = path.join(buttonDir, 'Button.vue');
            const client = new RegistryClient();
            const entry = {
                item: { ...await client.fetchItem('button'), integrity: 'sha256-button' },
                registrySource: 'https://example.test/registry',
                files: [file],
            };
            await updateInstalledComponents(tmpDir, [entry]);
            mockedConfirm.mockImplementationOnce(async () => {
                await fs.writeFile(file, '<template>reinstalled</template>');
                await updateInstalledComponents(tmpDir, [entry]);
                return true;
            });

            await expect(remove(['button'], { cwd: tmpDir, silent: true })).rejects.toMatchObject({
                code: 'ACTION_CONFLICT',
                message: 'Component "button" changed while removal was pending. Run remove again.',
            });

            expect(await fs.readFile(file, 'utf-8')).toBe('<template>reinstalled</template>');
        });

        it('should prompt for confirmation when --yes is not set', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            mockedConfirm.mockResolvedValueOnce(true);

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true });

            expect(mockedConfirm).toHaveBeenCalledTimes(1);
            expect(mockedConfirm).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: expect.stringContaining('button'),
                }),
            );
        });
    });

    describe('dependency warning', () => {
        it('should warn when the removed component has no own registry dependencies but other components depend on it', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            const cardDir = await createComponent('card', {
                'Card.vue': '<template>card</template>',
            });

            await registerComponent('button', buttonDir);
            await registerComponent('card', cardDir);
            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('card') && m.includes('depends on') && m.includes('button'))).toBe(true);
        });

        it('should warn when other installed components depend on the removed component', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            vi.spyOn(RegistryClient.prototype, 'fetchItem').mockImplementation(async (name: string) => {
                if (name === 'button') {
                    return {
                        name: 'button',
                        type: 'registry:ui',
                        files: [],
                        dependencies: [],
                        registryDependencies: ['some-base'],
                        tailwind: {},
                        cssVars: {},
                    } satisfies RegistryItem;
                }
                if (name === 'card') {
                    return {
                        name: 'card',
                        type: 'registry:ui',
                        files: [],
                        dependencies: [],
                        registryDependencies: ['button'],
                        tailwind: {},
                        cssVars: {},
                    } satisfies RegistryItem;
                }
                throw new Error(`Unknown component: ${name}`);
            });

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            const cardDir = await createComponent('card', {
                'Card.vue': '<template>card</template>',
            });

            await registerComponent('button', buttonDir);
            await registerComponent('card', cardDir);
            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('card') && m.includes('depends on') && m.includes('button'))).toBe(true);
        });

        it('warns from installed declarations without fetching upstream', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            const fetchItemSpy = vi.spyOn(RegistryClient.prototype, 'fetchItem');

            await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            await createComponent('card', {
                'Card.vue': '<template>card</template>',
            });

            const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
            await fs.ensureDir(path.dirname(manifestPath));
            await fs.writeJson(manifestPath, {
                version: 1,
                components: {
                    button: {
                        name: 'button',
                        registrySource: 'https://default.example.test/registry',
                        integrity: 'sha256-button',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/button/Button.vue'],
                        dependencies: [],
                        registryDependencies: [],
                    },
                    card: {
                        name: 'card',
                        registrySource: 'https://custom.example.test/registry',
                        integrity: 'sha256-card',
                        installedAt: '2026-07-07T00:00:00.000Z',
                        files: ['src/components/card/Card.vue'],
                        dependencies: [],
                        registryDependencies: ['button@1.0.0'],
                    },
                },
            });

            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            expect(fetchItemSpy).not.toHaveBeenCalled();
            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('card') && m.includes('depends on') && m.includes('button'))).toBe(true);
        });

        it('should not warn when no other component depends on the removed component', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            vi.spyOn(RegistryClient.prototype, 'fetchItem').mockImplementation(async (name: string) => {
                if (name === 'button') {
                    return {
                        name: 'button',
                        type: 'registry:ui',
                        files: [],
                        dependencies: [],
                        registryDependencies: [],
                        tailwind: {},
                        cssVars: {},
                    } satisfies RegistryItem;
                }
                throw new Error(`Unknown component: ${name}`);
            });

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });

            await registerComponent('button', buttonDir);
            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('depends on'))).toBe(false);
        });
    });

    describe('orphan file cleanup', () => {
        it.each([false, true])('keeps manually placed sources when a manifest exists: %s', async (hasManifest) => {
            const component = '<script setup>import { useButton } from "@/composables/useButton";</script>';
            const dir = await createComponent('ui/button', { 'Button.vue': component });
            const helper = path.join(tmpDir, 'src/composables/useButton.ts');
            const content = 'export function useButton() {}';
            await fs.outputFile(helper, content);
            if (hasManifest) {
                const card = await createComponent('card', { 'Card.vue': '<template>card</template>' });
                await registerComponent('card', card);
            }

            for (const dryRun of [true, false]) {
                await remove(['button'], { cwd: tmpDir, silent: true, yes: true, dryRun });
            }

            expect(await fs.readFile(path.join(dir, 'Button.vue'), 'utf-8')).toBe(component);
            expect(await fs.readFile(helper, 'utf-8')).toBe(content);
            expect(getLoggedMessages(warnSpy)).toContainEqual(expect.stringContaining('No installation records for: button'));
            expect(mockedConfirm).not.toHaveBeenCalled();
            expect(successSpy).not.toHaveBeenCalled();
        });

        it('should prompt for orphan removal when --yes is not set and user accepts', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            mockedConfirm
                .mockResolvedValueOnce(true)
                .mockResolvedValueOnce(true);

            const buttonDir = await createComponent('button', {
                'Button.vue': [
                    `<script setup>import { useButton } from '@/composables/useButton.ts';</script>`,
                    `<template><button>Click</button></template>`,
                ].join('\n'),
            });

            const composablesDir = path.join(tmpDir, 'src', 'composables');
            await fs.mkdirp(composablesDir);
            const composablePath = path.join(composablesDir, 'useButton.ts');
            await fs.writeFile(composablePath, 'export function useButton() {}', 'utf-8');

            await registerComponent('button', buttonDir, [composablePath]);
            await remove(['button'], { cwd: tmpDir, silent: true });

            expect(mockedConfirm).toHaveBeenCalledTimes(2);
            expect(await fs.pathExists(composablePath)).toBe(false);
        });

        it('should keep orphaned files when user declines orphan removal', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            mockedConfirm
                .mockResolvedValueOnce(true)
                .mockResolvedValueOnce(false);

            const buttonDir = await createComponent('button', {
                'Button.vue': [
                    `<script setup>import { useButton } from '@/composables/useButton.ts';</script>`,
                    `<template><button>Click</button></template>`,
                ].join('\n'),
            });

            const composablesDir = path.join(tmpDir, 'src', 'composables');
            await fs.mkdirp(composablesDir);
            const composablePath = path.join(composablesDir, 'useButton.ts');
            await fs.writeFile(composablePath, 'export function useButton() {}', 'utf-8');

            await registerComponent('button', buttonDir, [composablePath]);
            await remove(['button'], { cwd: tmpDir, silent: true });

            expect(await fs.pathExists(composablePath)).toBe(true);

            const infoMessages = getLoggedMessages(infoSpy);
            expect(infoMessages.some(m => m.includes('Keeping orphaned'))).toBe(true);
        });

        it('should not treat files as orphaned if still imported by remaining components', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            const sharedImport = `<script setup>import { useShared } from '@/composables/useShared.ts';</script>`;

            const buttonDir = await createComponent('button', {
                'Button.vue': [
                    sharedImport,
                    `<template>btn</template>`,
                ].join('\n'),
            });
            await createComponent('card', {
                'Card.vue': [
                    sharedImport,
                    `<template>card</template>`,
                ].join('\n'),
            });

            const composablesDir = path.join(tmpDir, 'src', 'composables');
            await fs.mkdirp(composablesDir);
            const composablePath = path.join(composablesDir, 'useShared.ts');
            await fs.writeFile(composablePath, 'export function useShared() {}', 'utf-8');

            await registerComponent('button', buttonDir, [composablePath]);
            await remove(['button'], { cwd: tmpDir, silent: true, yes: true });

            expect(await fs.pathExists(composablePath)).toBe(true);
        });
    });

    describe('multiple components removal', () => {
        it('should remove multiple component directories at once', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            const cardDir = await createComponent('card', {
                'Card.vue': '<template>card</template>',
            });

            await registerComponent('button', buttonDir);
            await registerComponent('card', cardDir);
            await remove(['button', 'card'], { cwd: tmpDir, silent: true, yes: true });

            expect(await fs.pathExists(buttonDir)).toBe(false);
            expect(await fs.pathExists(cardDir)).toBe(false);

            const successMessages = getLoggedMessages(successSpy);
            expect(successMessages.some(m => m.includes('Removed'))).toBe(true);
        });

        it('should show all components in the confirmation prompt', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            mockedConfirm.mockResolvedValueOnce(true);

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });
            const cardDir = await createComponent('card', {
                'Card.vue': '<template>card</template>',
            });

            await registerComponent('button', buttonDir);
            await registerComponent('card', cardDir);
            await remove(['button', 'card'], { cwd: tmpDir, silent: true });

            expect(mockedConfirm).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: expect.stringMatching(/button.*card|card.*button/),
                }),
            );
        });
    });

    describe('non-existent component mixed with valid', () => {
        it('should warn about non-existent component but still remove the valid one', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);

            const buttonDir = await createComponent('button', {
                'Button.vue': '<template>btn</template>',
            });

            await registerComponent('button', buttonDir);
            await remove(['button', 'nonexistent'], { cwd: tmpDir, silent: true, yes: true });

            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('nonexistent') && m.includes('not installed'))).toBe(true);

            expect(await fs.pathExists(buttonDir)).toBe(false);

            const successMessages = getLoggedMessages(successSpy);
            expect(successMessages.some(m => m.includes('Removed'))).toBe(true);
        });

        it('should handle all non-existent components gracefully', async () => {
            mockedReadConfigSafe.mockResolvedValue(defaultConfig);
            await fs.mkdirp(path.join(tmpDir, 'src', 'components'));

            await remove(['foo', 'bar'], { cwd: tmpDir, silent: true, yes: true });

            const warnMessages = getLoggedMessages(warnSpy);
            expect(warnMessages.some(m => m.includes('foo') && m.includes('bar'))).toBe(true);

            const infoMessages = getLoggedMessages(infoSpy);
            expect(infoMessages.some(m => m.includes('No components to remove'))).toBe(true);
        });
    });
});
