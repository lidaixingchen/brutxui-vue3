vi.mock('../src/lib/audit.js', async (importOriginal) => {
    const original = await importOriginal<typeof import('../src/lib/audit.js')>();
    return {
        ...original,
        appendAuditLog: vi.fn().mockResolvedValue(undefined),
        withAuditLog: vi.fn(async (_cwd, _entry, action) => await action()),
    };
});

vi.mock('../src/lib/config.js', async (importOriginal) => {
    const original = await importOriginal<typeof import('../src/lib/config.js')>();
    return {
        ...original,
        readConfigOptional: vi.fn(),
    };
});

vi.mock('../src/lib/services/diff-service.js', async (importOriginal) => {
    const original = await importOriginal<typeof import('../src/lib/services/diff-service.js')>();
    return { ...original, getInstalledComponents: vi.fn() };
});

const mockPlanUpdate = vi.fn();
const mockExecute = vi.fn();

vi.mock('../src/lib/services/component-mutation-engine.js', () => {
    return {
        ComponentMutationEngine: class {
            planUpdate = mockPlanUpdate;
            execute = mockExecute;
        },
    };
});

vi.mock('@inquirer/prompts', () => ({
    checkbox: vi.fn().mockResolvedValue([]),
    confirm: vi.fn().mockResolvedValue(true),
}));

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { readConfigOptional } from '../src/lib/config.js';
import { RegistryClient, parseComponentSpecifier } from '../src/lib/registry-client.js';
import * as diffService from '../src/lib/services/diff-service.js';
import * as prompts from '@inquirer/prompts';
import { update } from '../src/commands/update.js';
import type { InstalledComponentManifest, RegistryItem, RegistryItemSnapshot } from '../src/lib/types.js';
import type { ComponentUpdatePlanOptions, PlanFileAction } from '../src/lib/services/component-mutation-engine.js';

const mockedReadConfigOptional = vi.mocked(readConfigOptional);
const mockedGetInstalledComponents = vi.mocked(diffService.getInstalledComponents);
const fetchItemWithMeta = () => vi.mocked(RegistryClient.prototype.fetchItemWithMeta);
const mockedCheckbox = vi.mocked(prompts.checkbox);
const mockedConfirm = vi.mocked(prompts.confirm);

const defaultConfig = {
    $schema: 'https://example.com/schema.json',
    style: 'brutalism',
    tailwind: { config: 'tailwind.config.js', css: 'src/index.css' },
    aliases: { components: '@/components', utils: '@/lib/utils', composables: '@/composables' },
};

const dummyCwd = path.join(os.tmpdir(), 'brutx-dummy-cwd');

describe('update command', () => {
    let savedEnv: string | undefined;
    let tmpDirs: string[];
    let plannedChanges: Record<string, PlanFileAction | 'registry'>;
    const setChanges = (changes: Record<string, PlanFileAction | 'registry'>) => {
        plannedChanges = changes;
    };

    beforeEach(() => {
        vi.clearAllMocks();
        tmpDirs = [];
        plannedChanges = {};
        savedEnv = process.env.BRUTX_NO_CACHE;
        process.env.BRUTX_NO_CACHE = '1';
        mockedReadConfigOptional.mockResolvedValue(defaultConfig);

        mockPlanUpdate.mockImplementation(async (opts: ComponentUpdatePlanOptions) => {
            const names = opts.components.map(specifier => parseComponentSpecifier(specifier).name);
            return {
                items: names.map(name => ({ name, registryDependencies: [] })),
                updateNames: new Set(names.filter(name => name in plannedChanges)),
                files: names.flatMap(name => {
                    const action = plannedChanges[name];
                    return action && action !== 'registry'
                        ? [{ componentName: name, filePath: `components/${name}.vue`, action }]
                        : [];
                }),
            };
        });

        mockExecute.mockImplementation(async plan => ({
            succeeded: [...plan.updateNames],
            skipped: [],
            filesWritten: [],
            filesDeleted: [],
            conflicts: [],
            dependencies: { status: 'skipped', packages: [] },
            manifestUpdated: true,
            stats: { createdFiles: 0, mergedFiles: 1, deletedFiles: 0, skippedFiles: 0 },
        }));
        vi.spyOn(RegistryClient.prototype, 'fetchItemWithMeta').mockImplementation(async (specifier, options) => {
            const { name } = parseComponentSpecifier(specifier);
            return {
                item: {
                    name,
                    type: 'registry:ui',
                    title: name,
                    description: name,
                    dependencies: [],
                    registryDependencies: [],
                    tailwind: {},
                    cssVars: {},
                    integrity: 'sha256-test',
                    files: [],
                },
                source: options?.sourceOverride ?? 'https://example.test/registry',
            };
        });
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await Promise.all(tmpDirs.map(dir => fs.remove(dir)));
        if (savedEnv === undefined) delete process.env.BRUTX_NO_CACHE;
        else process.env.BRUTX_NO_CACHE = savedEnv;
    });

    async function createProjectWithManifest(
        components: Record<string, Pick<InstalledComponentManifest, 'registrySource' | 'registryBaseSource' | 'version' | 'pendingFiles'>>,
    ): Promise<string> {
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-update-'));
        tmpDirs.push(tmpDir);
        const manifestPath = path.join(tmpDir, '.brutx', 'manifest.json');
        await fs.ensureDir(path.dirname(manifestPath));
        await fs.writeJson(manifestPath, {
            version: 1,
            components: Object.fromEntries(Object.entries(components).map(([name, entry]) => {
                const item: Record<string, unknown> = {
                    name,
                    ...entry,
                    integrity: `sha256-${name}`,
                    installedAt: '2026-07-07T00:00:00.000Z',
                    files: [`src/components/ui/${name}/${name}.vue`],
                    dependencies: [],
                    registryDependencies: [],
                    examples: [],
                };
                return [name, item];
            })),
        });
        return tmpDir;
    }

    describe('no config', () => {
        it('should throw CliError when components.json not found', async () => {
            mockedReadConfigOptional.mockResolvedValue(null);

            await expect(update([], { cwd: dummyCwd, silent: true }))
                .rejects.toThrow('No components.json found');
        });
    });

    describe('no installed components', () => {
        it('should return early when getInstalledComponents returns empty', async () => {
            mockedGetInstalledComponents.mockResolvedValue([]);

            await update([], { cwd: dummyCwd, silent: true });

            expect(fetchItemWithMeta()).not.toHaveBeenCalled();
            expect(mockPlanUpdate).not.toHaveBeenCalled();
        });

        it('should use provided component names instead of auto-discovery', async () => {

            await update(['badge'], { cwd: dummyCwd, silent: true });

            expect(mockedGetInstalledComponents).not.toHaveBeenCalled();
            expect(fetchItemWithMeta()).toHaveBeenCalledOnce();
        });
    });

    describe('all up-to-date', () => {
        it('does not execute when the plan has no updates', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['badge']);

            await update([], { cwd: dummyCwd, silent: true });

            expect(mockPlanUpdate).toHaveBeenCalledOnce();
            expect(mockExecute).not.toHaveBeenCalled();
        });
    });

    describe('has updates with --dry-run', () => {
        it('uses the same plan in dry-run mode', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button', 'badge']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: dummyCwd, silent: true, dryRun: true });

            expect(mockPlanUpdate).toHaveBeenCalledOnce();
            expect(mockExecute).toHaveBeenCalledWith(mockPlanUpdate.mock.settledResults[0]?.value, { dryRun: true });
        });

        it('should not prompt user in dry-run mode', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: dummyCwd, silent: true, dryRun: true });

            expect(mockedCheckbox).not.toHaveBeenCalled();
            expect(mockedConfirm).not.toHaveBeenCalled();
        });
    });

    describe('has updates with --yes --all', () => {
        it('executes the full plan when --force is specified', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button', 'badge']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: dummyCwd, silent: true, yes: true, all: true, force: true });

            expect(mockPlanUpdate).toHaveBeenCalledOnce();
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button', 'badge'],
                    overwrite: true,
                })
            );
            expect(mockExecute).toHaveBeenCalledOnce();
        });

        it('should update components with outdated manifest integrity even when files match latest', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['badge']);
            setChanges({ badge: 'registry' });

            await update([], { cwd: dummyCwd, silent: true, yes: true, all: true, force: true });

            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['badge'],
                    overwrite: true,
                })
            );
            expect(mockExecute).toHaveBeenCalledOnce();
        });

        it('should pass cwd and registry options to engine', async () => {
            const testCwd = path.join(os.tmpdir(), 'my-project');
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], {
                cwd: testCwd,
                silent: true,
                yes: true,
                force: true,
                registry: 'https://custom.registry.com',
            });

            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    overwrite: true,
                    registryOverride: 'https://custom.registry.com',
                })
            );
            expect(mockExecute).toHaveBeenCalledOnce();
        });

        it('should use manifest registry source when --registry is not provided', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry-a' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, force: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledWith('button', { sourceOverride: 'https://example.test/registry-a', useCache: true });
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    overwrite: true,
                })
            );
            expect(mockExecute).toHaveBeenCalledOnce();
        });

        it('should handle selected updates from multiple manifest registry sources', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry-a' },
                card: { registrySource: 'https://example.test/registry-b' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button', 'card']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, force: true });

            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: expect.arrayContaining(['button', 'card']),
                    overwrite: true,
                })
            );
            expect(mockExecute).toHaveBeenCalledOnce();
        });

        it('should let --registry override manifest registry sources', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry-a' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], {
                cwd: tmpDir,
                silent: true,
                yes: true,
                force: true,
                registry: 'https://override.test/registry',
            });

            expect(fetchItemWithMeta()).toHaveBeenCalledWith('button', { sourceOverride: 'https://override.test/registry', useCache: true });
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    registryOverride: 'https://override.test/registry',
                })
            );
        });
    });

    describe('multiple outdated components', () => {
        it('should update all outdated components with --all', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button', 'card', 'badge']);
            setChanges({ button: 'overwrite', card: 'create' });

            await update([], { cwd: dummyCwd, silent: true, yes: true, all: true, force: true });

            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button', 'card', 'badge'],
                })
            );
        });
    });

    describe('overwrite warning for local modifications', () => {
        it('should warn about modified files and proceed with --yes', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: dummyCwd, silent: true, yes: true, force: true });

            expect(mockedConfirm).not.toHaveBeenCalled();
            expect(mockPlanUpdate).toHaveBeenCalledOnce();
        });

        it('should ask for confirmation when not --yes and files are modified', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });
            mockedCheckbox.mockResolvedValue(['button']);
            mockedConfirm.mockResolvedValue(true);

            await update([], { cwd: dummyCwd, silent: true, force: true });

            expect(mockedConfirm).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: expect.stringContaining('Force overwrite'),
                    default: false,
                })
            );
            expect(mockPlanUpdate).toHaveBeenCalledOnce();
        });

        it('should cancel update when user declines overwrite confirmation', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });
            mockedCheckbox.mockResolvedValue(['button']);
            mockedConfirm.mockResolvedValue(false);

            await update([], { cwd: dummyCwd, silent: true, force: true });

            expect(mockPlanUpdate).toHaveBeenCalledOnce();
            expect(mockExecute).not.toHaveBeenCalled();
        });
    });

    describe('interactive selection', () => {
        it('should use checkbox for component selection when not --yes', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button', 'card']);
            setChanges({ button: 'overwrite', card: 'create' });
            mockedCheckbox.mockResolvedValue(['button']);
            mockedConfirm.mockResolvedValue(true);

            await update([], { cwd: dummyCwd, silent: true, force: true });

            expect(mockedCheckbox).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: 'Select components to update:',
                    choices: expect.arrayContaining([
                        expect.objectContaining({ value: 'button' }),
                        expect.objectContaining({ value: 'card' }),
                    ]),
                })
            );
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                })
            );
        });

        it('should return early when no components selected', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });
            mockedCheckbox.mockResolvedValue([]);

            await update([], { cwd: dummyCwd, silent: true });

            expect(mockPlanUpdate).toHaveBeenCalledOnce();
            expect(mockExecute).not.toHaveBeenCalled();
        });
    });

    describe('version-pinned components (update version constraints)', () => {
        const baseSource = 'https://raw.githubusercontent.com/org/repo/main/registry';
        const pinnedSource = baseSource.replace('/main/', '/v2.0.0/');
        const pendingFile = 'src/components/ui/button/button.vue';

        it('should skip version-pinned components by default', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry', version: 'v1.2.0' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true });

            expect(fetchItemWithMeta()).not.toHaveBeenCalled();
            expect(mockPlanUpdate).not.toHaveBeenCalled();
        });

        it.each([
            { version: '2.0.0', specifier: 'button@v2.0.0', source: baseSource },
            { version: 'v2.0.0', specifier: 'button@2.0.0', source: baseSource },
            { version: '2.0.0', specifier: 'button', source: pinnedSource },
        ])('retries a partial pin at $version with $specifier', async ({ version, specifier, source }) => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: pinnedSource, registryBaseSource: baseSource, version, pendingFiles: [pendingFile] },
            });
            setChanges({ button: 'overwrite' });

            await update([specifier], { cwd: tmpDir, silent: true, yes: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledWith(
                specifier, { sourceOverride: source, useCache: true },
            );
            expect(mockPlanUpdate).toHaveBeenCalledWith(expect.objectContaining({ components: [specifier], acrossVersions: false }));
        });

        it.each([
            { specifier: 'button@v3.0.0', source: pinnedSource },
            { specifier: 'button@latest', source: pinnedSource },
            { specifier: 'button@^2.0.0', source: pinnedSource },
            { specifier: 'button@2.x', source: pinnedSource },
            { specifier: 'button@v2.0.0', source: 'https://example.test/registry' },
        ])('keeps a partial pin at $source locked against $specifier', async ({ specifier, source }) => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: source, version: '2.0.0', pendingFiles: [pendingFile] },
            });
            setChanges({ button: 'overwrite' });

            await update([specifier], { cwd: tmpDir, silent: true, yes: true });

            expect(fetchItemWithMeta()).not.toHaveBeenCalled();
            expect(mockPlanUpdate).not.toHaveBeenCalled();
        });

        it('should update version-pinned components when --across-versions is passed', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: pinnedSource, registryBaseSource: baseSource, version: 'v2.0.0' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, acrossVersions: true, force: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledOnce();
            expect(fetchItemWithMeta()).toHaveBeenCalledWith('button', { sourceOverride: baseSource, useCache: true });
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    overwrite: true,
                })
            );
        });

        it.each([undefined, pinnedSource])('requires a registry override to change a pin with recorded base %s', async registryBaseSource => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: pinnedSource, registryBaseSource, version: 'v2.0.0' },
            });
            const options = { cwd: tmpDir, silent: true, yes: true, acrossVersions: true };
            setChanges({ button: 'overwrite' });

            await expect(update(['button@latest'], options)).rejects.toThrow('Pass --registry <base-registry>');
            expect(fetchItemWithMeta()).not.toHaveBeenCalled();
            expect(mockPlanUpdate).not.toHaveBeenCalled();

            await update(['button@latest'], { ...options, registry: baseSource });
            expect(fetchItemWithMeta()).toHaveBeenCalledWith('button@latest', { sourceOverride: baseSource, useCache: true });
        });

        it('should treat version="latest" as not pinned and update normally', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry', version: 'latest' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, force: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledOnce();
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    overwrite: true,
                })
            );
        });

        it('should treat missing version field as not pinned and update normally', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, force: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledOnce();
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    overwrite: true,
                })
            );
        });

        it('should update only non-pinned components in a mixed install', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry', version: 'v1.2.0' },
                badge: { registrySource: 'https://example.test/registry' },
                card: { registrySource: 'https://example.test/registry', version: 'v0.9.0' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button', 'badge', 'card']);
            setChanges({ badge: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, force: true });

            // only badge should be diffed and updated; button/card are version-pinned
            expect(fetchItemWithMeta()).toHaveBeenCalledTimes(1);
            expect(fetchItemWithMeta()).toHaveBeenCalledWith('badge', { sourceOverride: 'https://example.test/registry', useCache: true });
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['badge'],
                    overwrite: true,
                })
            );
        });

        it('should return early when all installed components are version-pinned', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry', version: 'v1.2.0' },
                badge: { registrySource: 'https://example.test/registry', version: 'v2.0.0' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button', 'badge']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true });

            expect(fetchItemWithMeta()).not.toHaveBeenCalled();
            expect(mockPlanUpdate).not.toHaveBeenCalled();
        });

        it('should respect --across-versions for mixed install and update all components', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: pinnedSource, registryBaseSource: baseSource, version: 'v2.0.0' },
                badge: { registrySource: 'https://example.test/registry' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button', 'badge']);
            setChanges({ button: 'overwrite', card: 'create', badge: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, acrossVersions: true, force: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledTimes(2);
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button', 'badge'],
                    overwrite: true,
                })
            );
        });

        it('should not skip version-pinned components when manifest is unavailable', async () => {
            // When readManifest fails (returns null), update should proceed normally
            // without version-pinning logic, since we cannot determine pinned state.
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: dummyCwd, silent: true, yes: true, all: true, force: true });

            expect(fetchItemWithMeta()).toHaveBeenCalledOnce();
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    overwrite: true,
                })
            );
        });
    });

    describe('network failure', () => {
        it('reports registry fetch errors', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            fetchItemWithMeta().mockRejectedValue(new Error('Network timeout'));

            await expect(update([], { cwd: dummyCwd, silent: true }))
                .rejects.toThrow('Network timeout');
        });
    });

    describe('--no-cache flag', () => {
        it('bypasses registry cache when requested', async () => {
            mockedGetInstalledComponents.mockResolvedValue(['badge']);

            await update([], { cwd: dummyCwd, silent: true, cache: false } as any);

            expect(fetchItemWithMeta()).toHaveBeenCalledWith('badge', { sourceOverride: undefined, useCache: false });
        });

        it('reuses the no-cache registry snapshot for the selected update plan', async () => {
            const tmpDir: string = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry' },
            });
            const localButtonFile: string = path.join(tmpDir, 'src/components/ui/button/Button.vue');
            await fs.ensureDir(path.dirname(localButtonFile));
            await fs.writeFile(localButtonFile, '<template><button>Old</button></template>\n');
            mockedGetInstalledComponents.mockResolvedValue(['button']);

            const registryItem: RegistryItem = {
                name: 'button',
                type: 'registry:ui',
                title: 'Button',
                description: 'Button',
                dependencies: [],
                registryDependencies: [],
                tailwind: {},
                cssVars: {},
                integrity: 'sha256-button-new',
                files: [
                    {
                        path: 'components/ui/button/Button.vue',
                        type: 'registry:ui',
                        content: '<template><button>New</button></template>\n',
                    },
                ],
            };
            const registrySource: string = 'https://mirror.example.test/registry';
            const fetchItemWithMetaSpy = vi.spyOn(RegistryClient.prototype, 'fetchItemWithMeta')
                .mockResolvedValue({ item: registryItem, source: registrySource });
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, force: true, cache: false });

            expect(fetchItemWithMetaSpy).toHaveBeenCalledTimes(1);
            expect(fetchItemWithMetaSpy).toHaveBeenCalledWith('button', { sourceOverride: 'https://example.test/registry', useCache: false });
            const planOptions: ComponentUpdatePlanOptions = mockPlanUpdate.mock.calls[0]?.[0] as ComponentUpdatePlanOptions;
            const snapshot: RegistryItemSnapshot | undefined = planOptions.registrySnapshots?.get('button');
            expect(snapshot).toEqual({ item: registryItem, source: registrySource });
        });
    });

    describe('default 3-way merge path (without --force)', () => {
        it('should execute 3-way merge and commit transaction when updates are available', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry' },
            });
            const buttonFile = path.join(tmpDir, 'src/components/ui/button/Button.vue');
            await fs.ensureDir(path.dirname(buttonFile));
            await fs.writeFile(buttonFile, '<template><button>3way</button></template>');

            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true });

            expect(mockPlanUpdate).toHaveBeenCalledTimes(1);
            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    conflictStrategy: 'markers',
                    overwrite: false,
                    useCache: true,
                })
            );
            expect(mockExecute).toHaveBeenCalledTimes(1);
        });

        it('should pass conflictStrategy when --ours or --theirs is specified', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            await update([], { cwd: tmpDir, silent: true, yes: true, all: true, ours: true });

            expect(mockPlanUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    components: ['button'],
                    conflictStrategy: 'ours',
                    overwrite: false,
                })
            );
        });

        it('should rollback transaction cleanly when merge execution fails', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            mockExecute.mockRejectedValueOnce(new Error('Merge disk I/O error'));

            await expect(update([], { cwd: tmpDir, silent: true, yes: true, all: true }))
                .rejects.toThrow('Merge disk I/O error');
        });
    });

    describe('conflict options validation', () => {
        it('should throw ACTION_CONFLICT when both --ours and --theirs are specified', async () => {
            await expect(update([], { cwd: dummyCwd, silent: true, ours: true, theirs: true }))
                .rejects.toThrow('Cannot specify both --ours and --theirs');
        });
    });

    describe('CI mode conflict handling', () => {
        it('should throw MERGE_CONFLICT_CI_BLOCKED when --ci is specified and conflicts exist', async () => {
            const tmpDir = await createProjectWithManifest({
                button: { registrySource: 'https://example.test/registry' },
            });
            mockedGetInstalledComponents.mockResolvedValue(['button']);
            setChanges({ button: 'overwrite' });

            mockExecute.mockResolvedValueOnce({
                succeeded: ['button'],
                skipped: [],
                filesWritten: [],
                filesDeleted: [],
                conflicts: [{ component: 'button', conflictFiles: ['src/components/ui/button/Button.vue'] }],
                dependencies: { status: 'skipped', packages: [] },
                manifestUpdated: true,
                stats: { createdFiles: 0, mergedFiles: 1, deletedFiles: 0, skippedFiles: 0 },
            });

            await expect(update([], { cwd: tmpDir, silent: true, yes: true, all: true, ci: true }))
                .rejects.toThrow('[CI Blocked] Unresolved merge conflicts detected during update');
        });
    });
});
